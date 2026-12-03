import { describe, expect, it } from 'vitest';

import {
  afterWalksAhead,
  forEachInTurns,
  walkAhead,
  yieldToEventLoop,
} from '@colanode/client/lib/turns';

// Stands for anything else the worker has to do: answer the page, finish a
// file or network call, run a timer.
const queueOtherWork = (order: string[]) => {
  setTimeout(() => order.push('other work'), 0);
};

// A clock the test moves by hand: each item "takes" the time given for it.
const clock = () => {
  let time = 0;
  return {
    now: () => time,
    spend: (ms: number) => {
      time += ms;
    },
  };
};

describe('yieldToEventLoop', () => {
  it('shows the problem: a plain loop of awaits lets nothing else run', async () => {
    const order: string[] = [];
    queueOtherWork(order);

    for (const item of ['a', 'b', 'c']) {
      await Promise.resolve().then(() => order.push(item));
    }

    expect(order).toEqual(['a', 'b', 'c']);
    await yieldToEventLoop();
    expect(order).toEqual(['a', 'b', 'c', 'other work']);
  });
});

describe('forEachInTurns', () => {
  it('lets other work run as soon as a turn is used up, not after the last item', async () => {
    const order: string[] = [];
    const time = clock();
    queueOtherWork(order);

    await forEachInTurns(
      ['a', 'b', 'c', 'd'],
      async (item) => {
        order.push(item);
        time.spend(30);
      },
      { turnMs: 50, now: time.now }
    );

    // 30 ms, then 60 ms: the turn is over after "b"
    expect(order).toEqual(['a', 'b', 'other work', 'c', 'd']);
  });

  it('does not stop for quick items: a turn takes as many as fit', async () => {
    const time = clock();
    let pauses = 0;

    await forEachInTurns(
      Array.from({ length: 100 }, (_, i) => i),
      async () => {
        time.spend(5);
      },
      {
        turnMs: 50,
        now: time.now,
        pause: async () => {
          pauses++;
        },
      }
    );

    // 100 items of 5 ms are 500 ms of work: ten turns, not a hundred
    expect(pauses).toBe(10);
  });

  it('gives a turn right after an item that is long on its own', async () => {
    const time = clock();
    const order: string[] = [];

    await forEachInTurns(
      ['big', 'small', 'small'],
      async (item) => {
        order.push(item);
        time.spend(item === 'big' ? 400 : 1);
      },
      {
        turnMs: 50,
        now: time.now,
        pause: async () => {
          order.push('turn');
        },
      }
    );

    expect(order).toEqual(['big', 'turn', 'small', 'small']);
  });

  it('counts a turn from the end of the pause, not from the start of the walk', async () => {
    const time = clock();
    let pauses = 0;

    await forEachInTurns(
      [1, 2, 3, 4],
      async () => {
        time.spend(30);
      },
      {
        turnMs: 50,
        now: time.now,
        pause: async () => {
          pauses++;
          // the others took a long while
          time.spend(1000);
        },
      }
    );

    // after items 2 and 4, not after every item once the clock has run on
    expect(pauses).toBe(2);
  });

  it('never runs two items at once', async () => {
    let running = 0;
    let most = 0;

    await forEachInTurns(
      [1, 2, 3, 4],
      async () => {
        running++;
        most = Math.max(most, running);
        await yieldToEventLoop();
        running--;
      },
      { turnMs: 0 }
    );

    expect(most).toBe(1);
  });

  it('stops at the item that fails and passes the error on', async () => {
    const seen: number[] = [];

    await expect(
      forEachInTurns([1, 2, 3], async (item) => {
        seen.push(item);
        if (item === 2) {
          throw new Error('no');
        }
      })
    ).rejects.toThrow('no');

    expect(seen).toEqual([1, 2]);
  });

  it('does nothing with nothing', async () => {
    await expect(
      forEachInTurns([], async () => {
        throw new Error('never called');
      })
    ).resolves.toBeUndefined();
  });
});

describe('walkAhead', () => {
  it('does not hold anything back when no walk goes ahead', async () => {
    await expect(afterWalksAhead()).resolves.toBeUndefined();
  });

  it('keeps the streams aside until the walk is over, then lets them go', async () => {
    const order: string[] = [];
    let finish: () => void = () => {};
    const walk = walkAhead(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        })
    );

    const stream = afterWalksAhead().then(() => order.push('stream item'));
    await yieldToEventLoop();
    await yieldToEventLoop();
    expect(order).toEqual([]);

    order.push('walk done');
    finish();
    await walk;
    await stream;
    expect(order).toEqual(['walk done', 'stream item']);
  });

  it('lets the page in during the walk, which only the streams wait for', async () => {
    const order: string[] = [];
    queueOtherWork(order);
    const stream = afterWalksAhead();

    await walkAhead(() =>
      forEachInTurns(
        ['a', 'b'],
        async (item) => {
          order.push(item);
        },
        { turnMs: 0 }
      )
    );
    void stream.then(() => order.push('stream item'));
    await yieldToEventLoop();

    expect(order).toEqual(['a', 'other work', 'b', 'stream item']);
  });

  it('waits for every walk when two spaces are handed over at once', async () => {
    let finishA: () => void = () => {};
    let finishB: () => void = () => {};
    const a = walkAhead(() => new Promise<void>((r) => (finishA = r)));
    const b = walkAhead(() => new Promise<void>((r) => (finishB = r)));

    let resumed = false;
    const stream = afterWalksAhead().then(() => {
      resumed = true;
    });

    finishA();
    await a;
    await yieldToEventLoop();
    expect(resumed).toBe(false);

    finishB();
    await b;
    await stream;
    expect(resumed).toBe(true);
  });

  it('lets the streams go again when the walk fails', async () => {
    const walk = walkAhead(async () => {
      await yieldToEventLoop();
      throw new Error('no');
    });
    const stream = afterWalksAhead();

    await expect(walk).rejects.toThrow('no');
    await expect(stream).resolves.toBeUndefined();
    await expect(afterWalksAhead()).resolves.toBeUndefined();
  });

  it('hands back what the walk returns', async () => {
    await expect(walkAhead(async () => 42)).resolves.toBe(42);
  });
});
