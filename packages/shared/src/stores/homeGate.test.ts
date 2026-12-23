import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHomeGate, HOME_WAIT_MS } from './homeGate';

describe('waiting for Home (DECISIONS.md#d-261)', () => {
  afterEach(() => void vi.useRealTimers());

  const watch = (promise: Promise<void>) => {
    let done = false;
    void promise.then(() => (done = true));
    return () => done;
  };

  it('goes on when Home has its rows, at the latest after the longest wait', async () => {
    vi.useFakeTimers();
    const gate = createHomeGate();
    const done = watch(gate.wait());
    await vi.advanceTimersByTimeAsync(HOME_WAIT_MS - 1);
    expect(done()).toBe(false);
    gate.shown();
    await vi.advanceTimersByTimeAsync(0);
    expect(done()).toBe(true);

    const other = createHomeGate();
    const late = watch(other.wait());
    await vi.advanceTimersByTimeAsync(HOME_WAIT_MS);
    expect(late()).toBe(true);
  });

  it('releases old waiters on reset and holds new ones', async () => {
    vi.useFakeTimers();
    const gate = createHomeGate();
    const old = watch(gate.wait());
    gate.reset();
    const fresh = watch(gate.wait());
    await vi.advanceTimersByTimeAsync(0);
    expect([old(), fresh()]).toEqual([true, false]);
  });
});
