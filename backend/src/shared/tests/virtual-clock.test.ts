import { describe, it, expect } from 'vitest';
import { createVirtualClock } from '../utils/virtual-clock.js';

const START = Date.UTC(2026, 0, 1);

describe('virtual clock', () => {
  it('fires due timers in deadline order, with the clock at each deadline', async () => {
    const clock = createVirtualClock(START);
    const fired: [string, number][] = [];
    clock.setTimeout(() => fired.push(['late', clock.now()]), 300);
    clock.setTimeout(() => {
      fired.push(['early', clock.now()]);
      clock.setTimeout(() => fired.push(['set by early', clock.now()]), 50);
    }, 100);
    clock.setTimeout(() => fired.push(['not due', clock.now()]), 500);

    await clock.advance(400);

    expect(fired).toEqual([['early', START + 100], ['set by early', START + 150], ['late', START + 300]]);
    expect(clock.now()).toBe(START + 400);
  });

  it('repeats intervals until they are cancelled, and never fires a cancelled timeout', async () => {
    const clock = createVirtualClock(START);
    const ticks: number[] = [];
    const interval = clock.setInterval(() => ticks.push(clock.now() - START), 1000);
    clock.setTimeout(() => ticks.push(-1), 500).cancel();

    await clock.advance(3500);
    interval.cancel();
    await clock.advance(5000);

    expect(ticks).toEqual([1000, 2000, 3000]);
  });

  it("finishes each timer's follow-up work before running the next timer", async () => {
    const clock = createVirtualClock(START);
    const order: string[] = [];
    clock.setTimeout(() => queueMicrotask(() => order.push('first follow-up')), 100);
    clock.setTimeout(() => order.push('second'), 200);

    await clock.advance(200);

    expect(order).toEqual(['first follow-up', 'second']);
  });
});
