import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { AppStartTrouble } from '@colanode/ui/components/app/app-start-trouble';

describe('AppStartTrouble', () => {
  it('says the wiki could not open, with the reason it was given', () => {
    const html = renderToStaticMarkup(
      <AppStartTrouble
        kind="failed"
        detail="SQLITE_CORRUPT: database disk image is malformed"
      />
    );

    expect(html).toContain('could not open on this device');
    expect(html).toContain('database disk image is malformed');
    // The id the start screen has always carried for a failed start.
    expect(html).toContain('data-testid="app-init-error"');
  });

  it('tells someone who is only waiting that waiting is usually right', () => {
    const html = renderToStaticMarkup(<AppStartTrouble kind="slow" />);

    expect(html).toContain('Still opening');
    expect(html).toContain('waiting is usually the right thing to do');
    expect(html).toContain('last resort');
    expect(html).not.toContain('app-start-trouble-detail');
  });

  it('explains a damaged copy in plain words', () => {
    const html = renderToStaticMarkup(
      <AppStartTrouble kind="damaged" detail="malformed" />
    );

    expect(html).toContain('is damaged');
    expect(html).toContain('cut short');
  });

  it('offers a reload and a reset, and never resets without asking', () => {
    for (const kind of ['failed', 'slow', 'damaged'] as const) {
      const html = renderToStaticMarkup(<AppStartTrouble kind={kind} />);

      expect(html).toContain('data-testid="app-init-error-reload"');
      expect(html).toContain('data-testid="app-start-trouble-reset"');
      // The button that actually wipes only exists after the first click.
      expect(html).not.toContain('app-start-trouble-reset-confirm');
    }
  });
});
