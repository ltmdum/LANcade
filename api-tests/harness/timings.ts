// The server's timings that cases move the clock by, and how long the harness waits on real time.
// `ANSWER_WITHIN_MS` comes from `@lancade/shared`, which the server reads it from.

/** How long the game waits on a player before they hold it up, and the Game Master may eject them. */
export const INACTIVE_AFTER_MS = 15_000;

/** How long a device may go without a heartbeat before it counts as offline. */
export const OFFLINE_AFTER_MS = 15_000;

/** How long the Game Master's page must have been silent before players may ask to take over. */
export const TAKEOVER_AFTER_MS = 20_000;

/** How long a timed round waits for late words once its clock runs out: `CLIENT_GRACE_MS`'s default. */
export const CLIENT_GRACE_MS = 5_000;

/** How long a wait on real time lasts (an event, a raw reply, the server noticing a closed stream), in milliseconds. */
export const WAIT_MS = 2000;
