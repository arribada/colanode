import { useEffect, useState } from 'react';

import { AppInitOutput, AppType } from '@colanode/client/types';
import { build } from '@colanode/core';
import { collections } from '@colanode/ui/collections';
import { AppAssets } from '@colanode/ui/components/app/app-assets';
import { AppLayout } from '@colanode/ui/components/app/app-layout';
import { AppLoading } from '@colanode/ui/components/app/app-loading';
import { AppReset } from '@colanode/ui/components/app/app-reset';
import { AppStartTrouble } from '@colanode/ui/components/app/app-start-trouble';
import { AppThemeProvider } from '@colanode/ui/components/app/app-theme-provider';
import { RadarProvider } from '@colanode/ui/components/app/radar-provider';
import { AppContext } from '@colanode/ui/contexts/app';
import { LOCAL_DAMAGED_EVENT } from '@colanode/ui/window';

interface AppProviderProps {
  type: AppType;
}

// How long "loading your workspace" may stay up alone. A start normally takes
// a few seconds, and a reload in the middle of a first sync about half a
// minute; past this the person is told what is going on and what they can do
// instead of being left to watch a spinner, which is how a start that would
// never finish used to look exactly like a slow one.
export const SLOW_START_MS = 90 * 1000;

const describe = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

export const AppProvider = ({ type }: AppProviderProps) => {
  const [initOutput, setInitOutput] = useState<AppInitOutput | null>(null);
  const [initError, setInitError] = useState<string | null>(null);
  const [slow, setSlow] = useState(false);
  const [damage, setDamage] = useState<string | null>(null);
  const [damageDismissed, setDamageDismissed] = useState(false);

  useEffect(() => {
    console.log(`Colanode | Version: ${build.version} | SHA: ${build.sha}`);

    const slowTimer = setTimeout(() => setSlow(true), SLOW_START_MS);

    window.colanode
      .init()
      .then((output) => {
        console.log('Colanode | Initialized');

        if (output === 'success') {
          collections
            .preload()
            .then(() => {
              setInitOutput('success');
            })
            .catch((err) => {
              setInitError(describe(err));
              setInitOutput('error');
              console.error('Colanode | Error preloading', err);
            });
        } else {
          if (output === 'error') {
            setInitError(window.colanode.initError?.() ?? null);
          }
          setInitOutput(output);
        }
      })
      .catch((err) => {
        // init() had no rejection handler: a worker that died left the
        // spinner up for good.
        setInitError(describe(err));
        setInitOutput('error');
        console.error('Colanode | Error initializing', err);
      });

    return () => clearTimeout(slowTimer);
  }, []);

  useEffect(() => {
    const onDamaged = (event: Event) => {
      const detail = (event as CustomEvent<{ message?: string | null }>).detail;
      setDamage(detail?.message ?? 'The local database cannot be read.');
    };

    window.addEventListener(LOCAL_DAMAGED_EVENT, onDamaged);
    return () => window.removeEventListener(LOCAL_DAMAGED_EVENT, onDamaged);
  }, []);

  return (
    <AppContext.Provider value={{ type }}>
      <AppThemeProvider init={initOutput}>
        <AppAssets />
        {initOutput === null && !slow && <AppLoading />}
        {initOutput === null && slow && (
          <div className="flex min-h-screen w-full items-center justify-center">
            <AppStartTrouble kind="slow" />
          </div>
        )}
        {initOutput === 'reset' && <AppReset />}
        {initOutput === 'error' && (
          <div className="flex min-h-screen w-full items-center justify-center">
            <AppStartTrouble kind="failed" detail={initError} />
          </div>
        )}
        {initOutput === 'success' && (
          <RadarProvider>
            <AppLayout type={type} />
          </RadarProvider>
        )}
        {initOutput === 'success' && damage !== null && !damageDismissed && (
          <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm">
            <div className="flex max-w-lg flex-col items-center rounded-lg border bg-background shadow-lg">
              <AppStartTrouble kind="damaged" detail={damage} />
              <button
                type="button"
                data-testid="app-start-damaged-later"
                className="mb-4 text-xs text-muted-foreground underline"
                onClick={() => setDamageDismissed(true)}
              >
                Not now
              </button>
            </div>
          </div>
        )}
      </AppThemeProvider>
    </AppContext.Provider>
  );
};
