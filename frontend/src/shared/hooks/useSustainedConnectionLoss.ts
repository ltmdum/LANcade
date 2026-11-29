import { useEffect, useState } from 'react';
import { CONNECTION_LOST_MESSAGE } from './useServerState';

/**
 * How long the connection must stay lost before it counts as a genuine
 * disconnection (e.g. the host stopping the server) rather than a blip the
 * browser recovers from on its own.
 */
export const CONNECTION_LOSS_GRACE_MS = 5_000;

/**
 * Report whether the live connection to the server has stayed lost for the
 * whole grace period. Any reconnection resets the clock.
 * @param connection Connection status from useServerState.
 * @param graceMs How long the loss must last before it is reported.
 * @returns True once the connection has been lost for at least graceMs.
 */
export function useSustainedConnectionLoss(
  connection: string,
  graceMs: number = CONNECTION_LOSS_GRACE_MS
): boolean {
  const [sustained, setSustained] = useState(false);
  const isLost = connection === CONNECTION_LOST_MESSAGE;

  useEffect(() => {
    setSustained(false);
    if (!isLost) return;
    const timer = window.setTimeout(() => setSustained(true), graceMs);
    return () => window.clearTimeout(timer);
  }, [isLost, graceMs]);

  return isLost && sustained;
}
