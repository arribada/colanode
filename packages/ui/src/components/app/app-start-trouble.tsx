// ABOUTME: What the app says when the copy of the wiki kept on this device will
// ABOUTME: not open, is slow to open, or is damaged -- with a way out each time.
import { TriangleAlert } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@colanode/ui/components/ui/button';
import { Spinner } from '@colanode/ui/components/ui/spinner';

export type StartTroubleKind = 'failed' | 'slow' | 'damaged';

interface AppStartTroubleProps {
  kind: StartTroubleKind;
  detail?: string | null;
}

const TITLES: Record<StartTroubleKind, string> = {
  failed: 'The wiki could not open on this device',
  slow: 'Still opening the wiki on this device',
  damaged: 'The copy of the wiki on this device is damaged',
};

const EXPLANATIONS: Record<StartTroubleKind, string> = {
  failed:
    'The copy of the wiki kept in this browser could not be opened. Reloading is often enough. If it fails again, reset the local data.',
  slow: 'Downloading the wiki to a device for the first time, or reloading in the middle of that, can keep this screen up for a minute or two: waiting is usually the right thing to do. If it never finishes, close any other tab or window where the wiki is open and reload this one. Resetting the local data is the last resort, since it starts the download over.',
  damaged:
    'A write to the copy kept in this browser was cut short, and part of it can no longer be read. Pages may fail to load until it is rebuilt.',
};

// The wording of the reset is the same everywhere: it is the one action that
// loses something, so what it loses is said before it runs, not after.
export const AppStartTrouble = ({ kind, detail }: AppStartTroubleProps) => {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const reset = async () => {
    setBusy(true);
    try {
      await window.colanode.reset();
    } catch (error) {
      console.error('Colanode | reset failed', error);
      setBusy(false);
    }
  };

  return (
    <div
      data-testid={kind === 'failed' ? 'app-init-error' : `app-start-${kind}`}
      className="flex w-full flex-col items-center justify-center gap-4 p-6 text-center"
    >
      {kind === 'slow' ? (
        <Spinner className="size-8" />
      ) : (
        <TriangleAlert className="size-12 text-destructive" />
      )}
      <h1 className="text-2xl font-semibold tracking-tight">{TITLES[kind]}</h1>
      <p className="max-w-md text-sm text-muted-foreground">
        {EXPLANATIONS[kind]}
      </p>
      {detail && (
        <p
          data-testid="app-start-trouble-detail"
          className="max-w-md break-words font-mono text-xs text-muted-foreground"
        >
          {detail}
        </p>
      )}
      {confirming ? (
        <div className="flex max-w-md flex-col items-center gap-3">
          <p className="text-sm text-foreground">
            Resetting clears what this browser stored and downloads everything
            again. Nothing on the server is deleted, but changes made on this
            device that were not sent yet are lost, and you will sign in again.
          </p>
          <div className="flex flex-row gap-2">
            <Button
              variant="ghost"
              className="min-h-11"
              disabled={busy}
              onClick={() => setConfirming(false)}
            >
              Cancel
            </Button>
            <Button
              data-testid="app-start-trouble-reset-confirm"
              variant="destructive"
              className="min-h-11"
              disabled={busy}
              onClick={reset}
            >
              {busy ? 'Resetting…' : 'Reset and reload'}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-row gap-2">
          <Button
            data-testid="app-init-error-reload"
            className="min-h-11 min-w-11"
            onClick={() => window.location.reload()}
          >
            Reload
          </Button>
          <Button
            data-testid="app-start-trouble-reset"
            variant="outline"
            className="min-h-11"
            onClick={() => setConfirming(true)}
          >
            Reset local data
          </Button>
        </div>
      )}
    </div>
  );
};
