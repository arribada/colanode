import { describe, expect, it } from 'vitest';

import {
  findJournalDefect,
  installedSqliteWasmSource,
} from '../../sqlite-journal-guard.js';

// The two shapes this method has had in @sqlite.org/sqlite-wasm's dist file.
// The other VFS in the same file ("opfs") has a method of the same name with
// a different body; it comes first there, and must not be the one inspected.
const OTHER_VFS = `
	xCheckReservedLock: function(pFile, pOut) {
		wasm.poke(pOut, 0, "i32");
		return 0;
	},
	xClose: function(pFile) {},
`;

const ALWAYS_RESERVED = `
	const ioMethods = {
		xCheckReservedLock: function(pFile, pOut) {
			const pool = getPoolForPFile(pFile);
			pool.log("xCheckReservedLock");
			pool.storeErr();
			wasm.poke32(pOut, 1);
			return 0;
		},
		xClose: function(pFile) {},
`;

const REAL_LOCKS = `
	const ioMethods = {
		xCheckReservedLock: function(pFile, pOut) {
			const pool = getPoolForPFile(pFile);
			pool.log("xCheckReservedLock");
			pool.storeErr();
			const file = pool.getOFileForS3File(pFile);
			wasm.poke32(pOut, pool.hasReservedLock(file.path) ? 1 : 0);
			return 0;
		},
		xClose: function(pFile) {},
`;

describe('sqlite-journal-guard', () => {
  it('reports the pool that always claims a write lock is held', () => {
    expect(findJournalDefect(OTHER_VFS + ALWAYS_RESERVED)).toMatch(
      /never rolled back/
    );
  });

  it('accepts the pool that answers from the locks really held', () => {
    expect(findJournalDefect(OTHER_VFS + REAL_LOCKS)).toBeNull();
  });

  it('reports a pool it can no longer find rather than passing it', () => {
    expect(findJournalDefect(OTHER_VFS)).toMatch(/not found/);
    expect(findJournalDefect('')).toMatch(/not found/);
  });

  it('reports a pool that stopped reading the locks', () => {
    const changed = REAL_LOCKS.replace(
      'pool.hasReservedLock(file.path) ? 1 : 0',
      '0'
    );
    expect(findJournalDefect(changed)).toMatch(/no longer reads the locks/);
  });

  it('finds nothing wrong with the sqlite-wasm this app is built with', () => {
    expect(findJournalDefect(installedSqliteWasmSource())).toBeNull();
  });
});
