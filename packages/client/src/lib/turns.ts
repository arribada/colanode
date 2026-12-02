// ABOUTME: Lets the event loop run between two steps of a long piece of work,
// ABOUTME: so the rest of the app keeps being answered while that work goes on.

// The local database answers synchronously, so every `await` on a query is a
// microtask, and a loop made of such awaits never hands control back: the
// messages of the page, timers, network and file callbacks all wait until the
// loop ends. Awaiting this between two steps lets them through.
export const yieldToEventLoop = (): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, 0));

// Applies `apply` to each item, one after the other, and lets the event loop
// run between two items. A step that fails stops the walk, as a plain loop
// would.
export const forEachInTurns = async <T>(
  items: readonly T[],
  apply: (item: T) => Promise<void>
): Promise<void> => {
  for (const item of items) {
    await apply(item);
    await yieldToEventLoop();
  }
};
