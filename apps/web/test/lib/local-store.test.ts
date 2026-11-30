import { describe, expect, it, vi } from 'vitest';

import {
  describeError,
  isCorruptError,
  isLockedError,
  requestLocalReset,
  RESET_MARKER,
  retryWhileLocked,
} from '@colanode/web/lib/local-store';

import { MockFileSystemDirectoryHandle } from '../helpers/mock-opfs';

const locked = () =>
  new DOMException(
    'Access Handles cannot be created if there is another open Access Handle or Writable stream associated with the same file.',
    'NoModificationAllowedError'
  );

describe('lib/local-store', () => {
  describe('isLockedError', () => {
    it('recognises a file whose handle is still held', () => {
      expect(isLockedError(locked())).toBe(true);
    });

    it('recognises it once an error wrapper has kept only the text', () => {
      expect(
        isLockedError(
          new Error('NoModificationAllowedError: No modification allowed')
        )
      ).toBe(true);
    });

    it('does not mistake other failures for a held file', () => {
      expect(isLockedError(new DOMException('gone', 'NotFoundError'))).toBe(
        false
      );
      expect(isLockedError(new Error('database disk image is malformed'))).toBe(
        false
      );
      expect(isLockedError(null)).toBe(false);
      expect(isLockedError('NoModificationAllowedError')).toBe(false);
    });
  });

  describe('isCorruptError', () => {
    it('recognises SQLITE_CORRUPT by its result code', () => {
      expect(isCorruptError({ resultCode: 11, message: 'x' })).toBe(true);
    });

    it('recognises the extended corruption codes, which share the low byte', () => {
      // SQLITE_CORRUPT_INDEX = 11 | (3 << 8)
      expect(isCorruptError({ resultCode: 779, message: 'x' })).toBe(true);
    });

    it('recognises a file that is no longer a database', () => {
      expect(isCorruptError({ resultCode: 26, message: 'x' })).toBe(true);
    });

    it('recognises the message when the code was lost on the way', () => {
      expect(
        isCorruptError(
          new Error(
            'SQLITE_CORRUPT: sqlite3 result code 11: database disk image is malformed'
          )
        )
      ).toBe(true);
    });

    it('leaves ordinary SQL failures alone', () => {
      // SQLITE_CONSTRAINT = 19, SQLITE_BUSY = 5
      expect(
        isCorruptError({ resultCode: 19, message: 'UNIQUE constraint failed' })
      ).toBe(false);
      expect(
        isCorruptError({ resultCode: 5, message: 'database is locked' })
      ).toBe(false);
      expect(isCorruptError(new Error('no such table: nodes'))).toBe(false);
      expect(isCorruptError(undefined)).toBe(false);
    });
  });

  describe('describeError', () => {
    it('puts the name in front when the message does not carry it', () => {
      expect(
        describeError(
          new DOMException(
            'No modification allowed',
            'NoModificationAllowedError'
          )
        )
      ).toBe('NoModificationAllowedError: No modification allowed');
    });

    it('does not repeat a name the message already starts with', () => {
      const error = new Error(
        'SQLITE_CORRUPT: database disk image is malformed'
      );
      error.name = 'SQLITE_CORRUPT';
      expect(describeError(error)).toBe(
        'SQLITE_CORRUPT: database disk image is malformed'
      );
    });

    it('stays on one line and within a readable length', () => {
      const text = describeError(
        new Error(`first\n  second ${'x'.repeat(500)}`)
      );
      expect(text).not.toMatch(/\n/);
      expect(text.length).toBeLessThanOrEqual(303);
      expect(text.endsWith('...')).toBe(true);
    });

    it('copes with things that are not errors', () => {
      expect(describeError('plain text')).toBe('plain text');
      expect(describeError(null)).toBe('null');
    });
  });

  describe('retryWhileLocked', () => {
    const noSleep = () => Promise.resolve();

    it('returns at once when nothing is held', async () => {
      const run = vi.fn().mockResolvedValue('pool');
      await expect(retryWhileLocked(run, { sleep: noSleep })).resolves.toBe(
        'pool'
      );
      expect(run).toHaveBeenCalledTimes(1);
      expect(run).toHaveBeenCalledWith(0);
    });

    it('tries again while the file is held, and tells the attempt number', async () => {
      const run = vi
        .fn()
        .mockRejectedValueOnce(locked())
        .mockRejectedValueOnce(locked())
        .mockResolvedValue('pool');

      await expect(retryWhileLocked(run, { sleep: noSleep })).resolves.toBe(
        'pool'
      );
      expect(run.mock.calls.map((call) => call[0])).toEqual([0, 1, 2]);
    });

    it('waits longer between attempts, up to four times the base delay', async () => {
      const waits: number[] = [];
      const run = vi.fn().mockRejectedValue(locked());

      await expect(
        retryWhileLocked(run, {
          attempts: 7,
          delayMs: 100,
          sleep: (ms) => {
            waits.push(ms);
            return Promise.resolve();
          },
        })
      ).rejects.toMatchObject({ name: 'NoModificationAllowedError' });

      expect(run).toHaveBeenCalledTimes(7);
      expect(waits).toEqual([100, 200, 300, 400, 400, 400]);
    });

    it('does not retry an error that waiting cannot fix', async () => {
      const run = vi
        .fn()
        .mockRejectedValue(new Error('database disk image is malformed'));

      await expect(retryWhileLocked(run, { sleep: noSleep })).rejects.toThrow(
        'malformed'
      );
      expect(run).toHaveBeenCalledTimes(1);
    });
  });

  describe('requestLocalReset', () => {
    it('only leaves the marker, and removes nothing', async () => {
      const root = new MockFileSystemDirectoryHandle();
      await root.getDirectoryHandle('workspaces', { create: true });
      vi.stubGlobal('navigator', {
        storage: { getDirectory: vi.fn().mockResolvedValue(root) },
      });

      await requestLocalReset();

      expect(root.hasEntry(RESET_MARKER)).toBe(true);
      expect(root.hasEntry('workspaces')).toBe(true);
    });
  });
});
