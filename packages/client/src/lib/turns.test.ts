import { describe, expect, it } from 'vitest';

import { forEachInTurns, yieldToEventLoop } from '@colanode/client/lib/turns';

// Stands for anything else the worker has to do: answer the page, finish a
// file or network call, run a timer.
const queueOtherWork = (order: string[]) => {
  setTimeout(() => order.push('other work'), 0);
};

describe('lib/turns', () => {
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

  it('lets other work run right after the first item, not after the last', async () => {
    const order: string[] = [];
    queueOtherWork(order);

    await forEachInTurns(['a', 'b', 'c'], async (item) => {
      order.push(item);
    });

    expect(order).toEqual(['a', 'other work', 'b', 'c']);
  });

  it('gives work queued in the middle its turn before the next item', async () => {
    const order: string[] = [];

    await forEachInTurns(['a', 'b', 'c'], async (item) => {
      order.push(item);
      if (item === 'b') {
        queueOtherWork(order);
      }
    });

    expect(order).toEqual(['a', 'b', 'other work', 'c']);
  });

  it('never runs two items at once', async () => {
    let running = 0;
    let most = 0;

    await forEachInTurns([1, 2, 3, 4], async () => {
      running++;
      most = Math.max(most, running);
      await yieldToEventLoop();
      running--;
    });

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
