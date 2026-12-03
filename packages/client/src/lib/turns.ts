// ABOUTME: Lets the event loop run between two steps of a long piece of work,
// ABOUTME: and lets one kind of sync work go ahead of another while it does.

// The local database answers synchronously, so every `await` on a query is a
// microtask, and a loop made of such awaits never hands control back: the
// messages of the page, timers, network and file callbacks all wait until the
// loop ends. Awaiting this between two steps lets them through.
export const yieldToEventLoop = (): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, 0));

// How long a walk works before it gives the others a turn. Short enough that
// a query of the page waiting behind it is not felt.
export const TURN_MS = 50;

interface TurnOptions {
  turnMs?: number;
  now?: () => number;
  pause?: () => Promise<void>;
}

// Applies `apply` to each item, one after the other, and lets the event loop
// run whenever `turnMs` of work has been done since it last did. An item is
// never cut: a long one simply ends the turn it is in. A step that fails stops
// the walk, as a plain loop would.
export const forEachInTurns = async <T>(
  items: readonly T[],
  apply: (item: T) => Promise<void>,
  options: TurnOptions = {}
): Promise<void> => {
  const turnMs = options.turnMs ?? TURN_MS;
  const now = options.now ?? Date.now;
  const pause = options.pause ?? yieldToEventLoop;

  let turnStartedAt = now();
  for (const item of items) {
    await apply(item);
    if (now() - turnStartedAt >= turnMs) {
      await pause();
      turnStartedAt = now();
    }
  }
};

// ------------------------------------------------------------ going ahead
//
// Giving turns has a cost of its own: every turn a walk gives is taken by
// whatever else is waiting, the other sync work included. The hand-over of a
// space gave a turn to the page and found the streams of every space helping
// themselves as well: the documents, which are what fills the pages, took
// twice as long to arrive (505 s against 260 s on a first sync).
//
// Before it gave any turn, the hand-over had the thread to itself for a whole
// page and the streams only moved while it waited for the network. That order
// is kept on purpose here: work run through `walkAhead` goes first, and the
// streams stand aside with `afterWalksAhead` until none is left. The page and
// the start of the app are not sync work and never wait on this.

let walksAhead = 0;
let standingAside: Array<() => void> = [];

export const walkAhead = async <T>(work: () => Promise<T>): Promise<T> => {
  walksAhead++;
  try {
    return await work();
  } finally {
    walksAhead--;
    if (walksAhead === 0) {
      const waiting = standingAside;
      standingAside = [];
      for (const resume of waiting) {
        resume();
      }
    }
  }
};

// Resolves at once when nothing goes ahead, else when the last such walk ends.
export const afterWalksAhead = (): Promise<void> => {
  if (walksAhead === 0) {
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    standingAside.push(resolve);
  });
};
