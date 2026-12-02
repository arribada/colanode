import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { waitUntil } from '@colanode/ui/lib/wait-until';

describe('waitUntil', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('answers at once when the thing is already true', async () => {
    const isTrue = vi.fn(() => true);

    await expect(waitUntil(isTrue)).resolves.toBe(true);
    expect(isTrue).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('answers as soon as it becomes true, and stops checking', async () => {
    let known = false;
    const result = waitUntil(() => known, { intervalMs: 20, timeoutMs: 1000 });

    await vi.advanceTimersByTimeAsync(60);
    known = true;
    await vi.advanceTimersByTimeAsync(20);

    await expect(result).resolves.toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('gives up with false once the time is over', async () => {
    const isTrue = vi.fn(() => false);
    const result = waitUntil(isTrue, { intervalMs: 20, timeoutMs: 200 });

    await vi.advanceTimersByTimeAsync(220);

    await expect(result).resolves.toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not give up early', async () => {
    let settled = false;
    void waitUntil(() => false, { intervalMs: 20, timeoutMs: 200 }).then(() => {
      settled = true;
    });

    await vi.advanceTimersByTimeAsync(180);

    expect(settled).toBe(false);
  });
});
