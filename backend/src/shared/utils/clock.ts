/** A callback a clock runs later, until cancelled. */
export interface Timer {
  /** Stop the callback from running again. Does nothing once a one-off timer has run. */
  cancel(): void;
}

/**
 * Where the server, games and plugins read the time and set timers. The
 * server's host passes it in: the real clock, or the test server's virtual one.
 */
export interface Clock {
  /**
   * The current time.
   * @returns Milliseconds since the Unix epoch, like `Date.now()`.
   */
  now(): number;

  /**
   * Run a callback once, after a delay.
   * @param callback What to run.
   * @param delayMs How long to wait, in milliseconds.
   * @returns The timer, to cancel it.
   */
  setTimeout(callback: () => void, delayMs: number): Timer;

  /**
   * Run a callback repeatedly until the timer is cancelled.
   * @param callback What to run.
   * @param intervalMs How long between runs, in milliseconds.
   * @returns The timer, to cancel it.
   */
  setInterval(callback: () => void, intervalMs: number): Timer;
}

/**
 * The real clock. It reads `Date.now` and the global timers each time it is
 * called, so tests that replace them still control it.
 */
export const realClock: Clock = {
  now: () => Date.now(),
  setTimeout: (callback, delayMs) => {
    const id = setTimeout(callback, delayMs);
    return { cancel: () => clearTimeout(id) };
  },
  setInterval: (callback, intervalMs) => {
    const id = setInterval(callback, intervalMs);
    return { cancel: () => clearInterval(id) };
  },
};

/**
 * The clock a module's options give, or the real clock when they give none: the one
 * place a module falls back to it.
 * @param options The module's options, with an optional `clock`.
 * @returns The clock to read the time and set timers with.
 */
export function clockOf<C extends Pick<Clock, 'now'>>(options: { clock?: C }): C | Clock {
  return options.clock ?? realClock;
}
