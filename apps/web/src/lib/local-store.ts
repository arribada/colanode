// ABOUTME: Rules about the copy of the wiki this browser keeps (OPFS + SQLite):
// ABOUTME: which errors mean "held for a moment" or "damaged", and how a reset is asked for.

// Present at the root of the origin's private file system when the page asked
// for the local copy to be wiped. The worker carries the wipe out the next
// time it starts, before it opens a single database.
export const RESET_MARKER = 'reset.pending';

// Raw message a worker posts to its own page when it could not start.
export const INIT_FAILED_MESSAGE = 'colanode.init.failed';

// Channel every tab listens to for news about the local copy.
export const LOCAL_STATUS_CHANNEL = 'colanode.status';
export const LOCAL_DAMAGED_STATUS = 'damaged';

// What the page dispatches on `window` when a local database turns out to be
// unreadable. The name is repeated in packages/ui, which cannot import from
// the web app.
export const LOCAL_DAMAGED_EVENT = 'colanode:local-damaged';

type ErrorLike = { name?: unknown; message?: unknown; resultCode?: unknown };

const asErrorLike = (error: unknown): ErrorLike =>
  typeof error === 'object' && error !== null ? (error as ErrorLike) : {};

// A file whose access handle is still held: by another tab's worker, or by
// the worker this very page ran before a reload, which the browser has not
// finished tearing down. It clears by itself within moments.
export const isLockedError = (error: unknown): boolean => {
  const { name, message } = asErrorLike(error);
  if (name === 'NoModificationAllowedError') {
    return true;
  }

  return (
    typeof message === 'string' &&
    /NoModificationAllowedError|another open Access Handle/i.test(message)
  );
};

const SQLITE_CORRUPT = 11;
const SQLITE_NOTADB = 26;

// SQLite refusing a database file because its pages no longer add up. The
// extended codes (SQLITE_CORRUPT_INDEX, ...) share the low byte.
export const isCorruptError = (error: unknown): boolean => {
  const { resultCode, message } = asErrorLike(error);
  if (typeof resultCode === 'number') {
    const primary = resultCode & 0xff;
    if (primary === SQLITE_CORRUPT || primary === SQLITE_NOTADB) {
      return true;
    }
  }

  return (
    typeof message === 'string' &&
    /SQLITE_CORRUPT|SQLITE_NOTADB|database disk image is malformed|file is not a database/i.test(
      message
    )
  );
};

const MAX_DESCRIPTION_LENGTH = 300;

// One line a person can read back to whoever maintains the wiki.
export const describeError = (error: unknown): string => {
  const { name, message } = asErrorLike(error);
  let text: string;
  if (typeof message === 'string' && message.length > 0) {
    text =
      typeof name === 'string' && name.length > 0 && !message.includes(name)
        ? `${name}: ${message}`
        : message;
  } else if (typeof name === 'string' && name.length > 0) {
    text = name;
  } else {
    text = String(error);
  }

  const singleLine = text.replace(/\s+/g, ' ').trim();
  return singleLine.length > MAX_DESCRIPTION_LENGTH
    ? `${singleLine.slice(0, MAX_DESCRIPTION_LENGTH)}...`
    : singleLine;
};

interface RetryOptions {
  attempts?: number;
  delayMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

// Runs `run` again while it fails only because a file is still held. The
// wait grows up to four times `delayMs`; with the defaults that is about nine
// seconds in all, far longer than a browser needs to release a dead worker's
// handles. Any other error is thrown at once.
export const retryWhileLocked = async <T>(
  run: (attempt: number) => Promise<T>,
  options: RetryOptions = {}
): Promise<T> => {
  const attempts = options.attempts ?? 12;
  const delayMs = options.delayMs ?? 250;
  const sleep = options.sleep ?? defaultSleep;

  for (let attempt = 0; ; attempt++) {
    try {
      return await run(attempt);
    } catch (error) {
      if (!isLockedError(error) || attempt + 1 >= attempts) {
        throw error;
      }

      await sleep(delayMs * Math.min(attempt + 1, 4));
    }
  }
};

// Called from the page. It only leaves the marker: the files are held open by
// the worker, and removing a database from under an open connection is how a
// reset used to leave half a store behind.
export const requestLocalReset = async (): Promise<void> => {
  const root = await navigator.storage.getDirectory();
  await root.getFileHandle(RESET_MARKER, { create: true });
};
