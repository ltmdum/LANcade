/**
 * Marker broadcast with the public state while a round is waiting to start
 * after the pre-round 3-2-1-GO countdown. The round clock does not start
 * until `startsAt`.
 */
export interface StartPending {
  /** Server timestamp when the pending-start window began. */
  startedAt: number;
  /** Absolute timestamp when the round will actually begin. */
  startsAt: number;
}
