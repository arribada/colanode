// ABOUTME: Waits for something that is about to become true, checking at short
// ABOUTME: intervals, and gives up after a set time instead of waiting for ever.

interface WaitUntilOptions {
  timeoutMs?: number;
  intervalMs?: number;
}

// Resolves true as soon as `isTrue()` is, false once `timeoutMs` has passed.
// It checks at once, so something already true costs no wait at all.
export const waitUntil = (
  isTrue: () => boolean,
  options: WaitUntilOptions = {}
): Promise<boolean> => {
  const timeoutMs = options.timeoutMs ?? 4000;
  const intervalMs = options.intervalMs ?? 20;

  return new Promise((resolve) => {
    if (isTrue()) {
      resolve(true);
      return;
    }

    const startedAt = Date.now();
    const timer = setInterval(() => {
      if (isTrue()) {
        clearInterval(timer);
        resolve(true);
      } else if (Date.now() - startedAt >= timeoutMs) {
        clearInterval(timer);
        resolve(false);
      }
    }, intervalMs);
  });
};
