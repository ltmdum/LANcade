/**
 * Format milliseconds as mm:ss.
 * @param ms Duration in milliseconds.
 * @returns Formatted time string.
 */
export function formatMs(ms: number): string {
  const safeMs = Math.max(0, ms || 0);
  const totalSeconds = Math.ceil(safeMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/**
 * Work out when a round ends on this client's clock. Uses the server's
 * deadline, shifted by the clock skew, so a client that first sees the round
 * late (reload, reconnect) counts down to the same moment as everyone else.
 * Falls back to a full duration from now when the server sent no deadline.
 * @param serverEndsAt Round deadline in server time (ms), if known.
 * @param durationMs Round duration in milliseconds.
 * @param clockSkewMs Client clock minus server clock (ms).
 * @returns Round deadline in client time (ms).
 */
export function getLocalRoundEnd(
  serverEndsAt: number | null,
  durationMs: number,
  clockSkewMs: number,
): number {
  if (serverEndsAt === null) {
    return Date.now() + durationMs;
  }
  return serverEndsAt + clockSkewMs;
}
