import type { Clock, Timer } from './clock.js';

/** A clock whose time moves only when told, as the test server's does. */
export interface VirtualClock extends Clock {
  /**
   * Move the clock forward, running each timer that falls due on the way in
   * deadline order, with the clock set to its deadline. Like a real timer,
   * each gets a turn of the event loop, so the work it queues finishes before
   * the next one runs.
   * @param ms How far to move, in milliseconds.
   * @returns Resolves once the due timers and the work they queued have run.
   */
  advance(ms: number): Promise<void>;
}

interface ScheduledTimer {
  callback: () => void;
  dueAt: number;
  /** How often an interval repeats; null for a one-off timer. */
  intervalMs: number | null;
}

/**
 * Create a virtual clock.
 * @param start Its starting time, in milliseconds since the Unix epoch.
 * @returns Virtual clock.
 */
export function createVirtualClock(start: number): VirtualClock {
  let time = start;
  const timers = new Set<ScheduledTimer>();

  /**
   * The timer that falls due first by a given time.
   * @param until The latest deadline to consider.
   * @returns The timer, or null when none is due.
   */
  function nextDue(until: number): ScheduledTimer | null {
    let next: ScheduledTimer | null = null;
    for (const timer of timers) {
      if (timer.dueAt <= until && (!next || timer.dueAt < next.dueAt)) next = timer;
    }
    return next;
  }

  /**
   * Add a timer, due a given time from now.
   * @param callback What to run.
   * @param delayMs How long from now it is due.
   * @param intervalMs How often it repeats, or null for a one-off timer.
   * @returns The timer, to cancel it.
   */
  function schedule(callback: () => void, delayMs: number, intervalMs: number | null): Timer {
    const timer = { callback, dueAt: time + delayMs, intervalMs };
    timers.add(timer);
    return { cancel: () => timers.delete(timer) };
  }

  /**
   * Move the clock forward, running the timers that fall due on the way.
   * @param ms How far to move, in milliseconds.
   */
  async function advance(ms: number): Promise<void> {
    const target = time + ms;
    for (let timer = nextDue(target); timer; timer = nextDue(target)) {
      timers.delete(timer);
      time = timer.dueAt;
      if (timer.intervalMs !== null) {
        timer.dueAt += timer.intervalMs;
        timers.add(timer);
      }
      timer.callback();
      await new Promise<void>((resolve) => setImmediate(resolve));
    }
    time = target;
  }

  return {
    now: () => time,
    setTimeout: (callback, delayMs) => schedule(callback, delayMs, null),
    setInterval: (callback, intervalMs) => schedule(callback, intervalMs, intervalMs),
    advance,
  };
}
