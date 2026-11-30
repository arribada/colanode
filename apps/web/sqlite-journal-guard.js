// ABOUTME: Refuses to build the web app on a sqlite-wasm whose OPFS pool never
// ABOUTME: replays an interrupted write, which is how local copies got corrupted.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

// SQLite keeps a journal while it writes, and replays it on the next open if
// the write was cut short (tab reloaded or closed, browser killed). Before
// replaying, it asks the storage layer whether somebody else holds a write
// lock on the file. The "opfs-sahpool" layer of sqlite-wasm up to 3.53
// answered "yes" unconditionally, so the journal was never replayed and the
// database stayed torn for good. 3.54 answers from the locks really held.
//
// Returns a sentence describing the defect, or null when the source is fine.
// An implementation that cannot be found is reported too: after an upgrade
// that renames things, somebody has to look before this ships again.
export const findJournalDefect = (source) => {
  const start = source.search(
    /xCheckReservedLock:\s*function\s*\(pFile,\s*pOut\)\s*\{\s*const pool = getPoolForPFile\(pFile\);/
  );
  if (start < 0) {
    return 'the opfs-sahpool xCheckReservedLock implementation was not found, so it cannot be checked';
  }

  const end = source.indexOf('xClose:', start);
  const body = source.slice(start, end < 0 ? start + 600 : end);
  if (/poke32\(pOut,\s*1\)/.test(body)) {
    return 'opfs-sahpool always reports a reserved lock, so an interrupted write is never rolled back';
  }

  if (!/hasReservedLock\(/.test(body)) {
    return 'opfs-sahpool xCheckReservedLock no longer reads the locks actually held';
  }

  return null;
};

export const installedSqliteWasmSource = () => {
  const require = createRequire(import.meta.url);
  const manifest = require.resolve('@sqlite.org/sqlite-wasm/package.json');
  return readFileSync(join(dirname(manifest), 'dist', 'index.mjs'), 'utf8');
};

export const sqliteJournalGuard = () => ({
  name: 'sqlite-journal-guard',
  buildStart() {
    const defect = findJournalDefect(installedSqliteWasmSource());
    if (defect) {
      throw new Error(
        `@sqlite.org/sqlite-wasm is not safe to ship: ${defect}. ` +
          'Use 3.54.1-build1 or later (see apps/web/sqlite-journal-guard.js).'
      );
    }
  },
});
