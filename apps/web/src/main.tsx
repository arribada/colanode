import * as Comlink from 'comlink';
import { createRoot } from 'react-dom/client';

import { eventBus } from '@colanode/client/lib';
import { AppErrorBoundary } from '@colanode/ui/components/app/app-error-boundary';
import { PublicShare } from '@colanode/ui/components/share/public-share';
import { Toaster } from '@colanode/ui/components/ui/sonner';
import {
  capturePwaInstallPrompt,
  requestDurableStorage,
} from '@colanode/ui/lib/pwa';
import { getThemeVariables } from '@colanode/ui/lib/themes';
import { BrowserNotSupported } from '@colanode/web/components/browser-not-supported';
import {
  INIT_FAILED_MESSAGE,
  LOCAL_DAMAGED_EVENT,
  LOCAL_DAMAGED_STATUS,
  LOCAL_STATUS_CHANNEL,
  requestLocalReset,
} from '@colanode/web/lib/local-store';
import { ColanodeWorkerApi } from '@colanode/web/lib/types';
import { isOpfsSupported } from '@colanode/web/lib/utils';
import { Root } from '@colanode/web/root';
import {
  disableWebPush,
  enableWebPush,
  getWebPushState,
  isWebPushSupported,
} from '@colanode/web/services/push-service';
import DedicatedWorker from '@colanode/web/workers/dedicated?worker';

window.addEventListener('error', (event) => {
  console.error('[Web] Uncaught window error', event.error ?? event.message, {
    filename: event.filename,
    lineno: event.lineno,
    colno: event.colno,
  });
});

window.addEventListener('unhandledrejection', (event) => {
  console.error('[Web] Unhandled promise rejection', event.reason);
});

// Chromium fires beforeinstallprompt once, early in the page's life. The
// sidebar mounts long after, so the event is caught here or the "Install in
// this browser" entry never has a prompt to open.
capturePwaInstallPrompt();

// A deploy replaces every content-hashed chunk, so a tab left open across one
// asks for chunk names that no longer exist the moment it lazy-loads anything
// -- the editor, a database view. Vite raises this event for exactly that
// case. Reload once to pick up the new entry; the session flag makes a reload
// loop impossible if the chunk is missing for any other reason.
const PRELOAD_RELOAD_FLAG = 'colanode.preload-reload';
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  let alreadyReloaded = false;
  try {
    alreadyReloaded = sessionStorage.getItem(PRELOAD_RELOAD_FLAG) === '1';
    sessionStorage.setItem(PRELOAD_RELOAD_FLAG, '1');
  } catch {
    // Private windows can refuse sessionStorage. Reloading once is still
    // better than leaving the user on a broken page.
  }
  if (alreadyReloaded) {
    console.error('[Web] chunk still missing after a reload, giving up');
    return;
  }
  console.warn('[Web] stale chunk after a deploy, reloading once');
  window.location.reload();
});

const initializeApp = async () => {
  // Phones and narrow viewports are supported by the responsive mobile
  // layout (useIsMobile, SidebarMobile, LayoutMobile, comments-sheet -- see
  // packages/ui), so we no longer gate rendering on a user-agent check here.
  // OPFS is the only real hard requirement: the client engine needs it for
  // local storage/sync, and there is no fallback.
  // Public share links (/share/<token>) render a STANDALONE, read-only viewer
  // that talks only to /share-api over fetch — no local DB, dedicated worker or
  // OPFS. Handle it BEFORE the OPFS gate so an external visitor (including a
  // browser without OPFS, e.g. some private windows) can open a shared page.
  const sharePrefix = '/share/';
  if (window.location.pathname.startsWith(sharePrefix)) {
    const token = decodeURIComponent(
      window.location.pathname.slice(sharePrefix.length).split('/')[0] ?? ''
    );
    // Public share pages don't follow the OS dark preference; they honour the
    // reader's OWN persisted choice (arribada-share-theme — the same key
    // PublicShell writes), defaulting to LIGHT when unset. Apply the full theme
    // variables + dark class before first paint so a reader who picked dark gets
    // no light flash on each load, and every token (not just --background) is
    // defined; PublicShell then keeps the toggle in sync.
    const themeEl = document.documentElement;
    let shareMode: 'light' | 'dark' = 'light';
    try {
      if (localStorage.getItem('arribada-share-theme') === 'dark') {
        shareMode = 'dark';
      }
    } catch {
      // localStorage may be unavailable (e.g. private windows) → default light
    }
    if (shareMode === 'dark') {
      themeEl.classList.add('dark');
    } else {
      themeEl.classList.remove('dark');
    }
    const shareVars = getThemeVariables(shareMode, undefined);
    for (const [key, value] of Object.entries(shareVars)) {
      themeEl.style.setProperty(key, value);
    }
    const shareRoot = createRoot(
      document.getElementById('root') as HTMLElement
    );
    shareRoot.render(
      <AppErrorBoundary context="web-share">
        <PublicShare token={token} />
        <Toaster />
      </AppErrorBoundary>
    );
    return;
  }

  const hasOpfsSupport = await isOpfsSupported();
  if (!hasOpfsSupport) {
    const root = createRoot(document.getElementById('root') as HTMLElement);
    root.render(<BrowserNotSupported />);
    return;
  }

  // The local database is the whole point of working offline. Ask the browser
  // not to evict it -- from the installed app only, where the grant is silent.
  void requestDurableStorage().catch((error: unknown) => {
    console.warn('[Web] durable storage request failed', error);
  });

  const worker = new DedicatedWorker();
  const workerApi = Comlink.wrap<ColanodeWorkerApi>(worker);

  // Why the worker could not start, when it could not. It arrives as a plain
  // message (Comlink ignores anything without its own id) just before init()
  // answers 'error', so the start screen can say what happened.
  let initError: string | null = null;
  worker.addEventListener('message', (event: MessageEvent) => {
    const data = event.data as { type?: string; message?: string } | null;
    if (data?.type === INIT_FAILED_MESSAGE) {
      initError = data.message ?? null;
    }
  });

  // A database that SQLite refuses to read is announced to every tab by the
  // worker that owns it. Passed on as a window event for the UI to pick up.
  const localStatus = new BroadcastChannel(LOCAL_STATUS_CHANNEL);
  localStatus.onmessage = (event: MessageEvent) => {
    const data = event.data as { type?: string; message?: string } | null;
    if (data?.type === LOCAL_DAMAGED_STATUS) {
      window.dispatchEvent(
        new CustomEvent(LOCAL_DAMAGED_EVENT, {
          detail: { message: data.message ?? null },
        })
      );
    }
  };

  window.colanode = {
    init: async () => {
      return workerApi.init();
    },
    initError: () => initError,
    // The page only asks; the worker wipes the store when it next starts,
    // before opening anything. Going through the worker would not do: it is
    // the one holding the files, and it may be the very thing that is stuck.
    //
    // It leaves for "/" and not for the current address: once the store is
    // empty nobody is signed in, and a workspace address would then answer
    // "Workspace not found" where "/" leads to the sign-in screen. The
    // promise is left pending on purpose, so that a caller's own reload()
    // cannot run and cancel the navigation.
    reset: async () => {
      await requestLocalReset();
      window.location.replace('/');
      await new Promise<never>(() => {});
    },
    executeMutation: async (input) => {
      return workerApi.executeMutation(input);
    },
    executeQuery: async (input) => {
      return workerApi.executeQuery(input);
    },
    executeQueryAndSubscribe: async (key, input) => {
      return workerApi.executeQueryAndSubscribe(key, input);
    },
    saveTempFile: async (file) => {
      return workerApi.saveTempFile(file);
    },
    unsubscribeQuery: async (queryId) => {
      return workerApi.unsubscribeQuery(queryId);
    },
    openExternalUrl: async (url) => {
      window.open(url, '_blank');
    },
    showItemInFolder: async () => {
      // No-op on web
    },
    // The web app sends the whole tab to the identity provider and comes back
    // on the callback route; only the desktop app needs a window of its own.
    openOidcLogin: async () => ({ error: 'unsupported' }),
    showFileSaveDialog: async () => undefined,
    push: {
      enable: (userId, vapidPublicKey) =>
        vapidPublicKey
          ? enableWebPush(userId, vapidPublicKey)
          : Promise.resolve(false),
      disable: (userId) => disableWebPush(userId),
      getState: () => getWebPushState(),
      isSupported: () => isWebPushSupported(),
    },
  };

  window.eventBus = eventBus;

  workerApi.subscribe(
    Comlink.proxy((event) => {
      eventBus.publish(event);
    })
  );

  const root = createRoot(document.getElementById('root') as HTMLElement);
  // Intentional double boundary: <Root> renders <App type="web"/>, which
  // already wraps its own children in an AppErrorBoundary
  // (context={`app-${type}`}) inside packages/ui, so this outer instance is
  // a last-resort net around Root/App's own render/mount, not a duplicate of
  // the inner one. Kept distinct via the "web-main" context label so logs
  // show which layer actually caught the error.
  root.render(
    <AppErrorBoundary context="web-main">
      <Root />
    </AppErrorBoundary>
  );
};

initializeApp().catch((error) => {
  console.error('[Web] Failed to initialize app', error);
  const root = createRoot(document.getElementById('root') as HTMLElement);
  root.render(<BrowserNotSupported />);
});
