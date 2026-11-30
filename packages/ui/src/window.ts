import { EventBus } from '@colanode/client/lib';
import { MutationInput, MutationResult } from '@colanode/client/mutations';
import { QueryInput, QueryMap } from '@colanode/client/queries';
import { AppInitOutput, TempFile } from '@colanode/client/types';

interface SaveDialogOptions {
  name: string;
}

export type WebPushState = 'unsupported' | 'denied' | 'enabled' | 'disabled';

// Dispatched on `window` by the web app when a local database turns out to be
// unreadable; `detail.message` carries what SQLite said.
export const LOCAL_DAMAGED_EVENT = 'colanode:local-damaged';

export interface ColanodeWindowApi {
  init: () => Promise<AppInitOutput>;
  // Web only: what went wrong when init() answered 'error'.
  initError?: () => string | null;
  reset: () => Promise<void>;
  executeMutation: <T extends MutationInput>(
    input: T
  ) => Promise<MutationResult<T>>;
  executeQuery: <T extends QueryInput>(
    input: T
  ) => Promise<QueryMap[T['type']]['output']>;
  executeQueryAndSubscribe: <T extends QueryInput>(
    key: string,
    input: T
  ) => Promise<QueryMap[T['type']]['output']>;
  unsubscribeQuery: (key: string) => Promise<void>;
  saveTempFile: (file: File) => Promise<TempFile>;
  openExternalUrl: (url: string) => Promise<void>;
  // Desktop only: runs an identity provider's redirect in a window of its own
  // and hands back what it came back with.
  openOidcLogin: (options: {
    url: string;
    redirectUri: string;
  }) => Promise<{ code?: string; state?: string; error?: string }>;
  showItemInFolder: (path: string) => Promise<void>;
  showFileSaveDialog: (
    options: SaveDialogOptions
  ) => Promise<string | undefined>;
  push: {
    enable: (userId: string, vapidPublicKey?: string) => Promise<boolean>;
    disable: (userId: string) => Promise<void>;
    getState: () => Promise<WebPushState>;
    isSupported: () => boolean;
  };
}

declare global {
  interface Window {
    colanode: ColanodeWindowApi;
    eventBus: EventBus;
  }
}
