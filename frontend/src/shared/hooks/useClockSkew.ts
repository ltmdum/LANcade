import { useMemo } from 'react';

/**
 * Estimate how far this client's clock is ahead of the server's clock,
 * re-measured each time a state update brings a new server timestamp.
 * Add the result to a server timestamp to get the same moment in client time.
 * @param serverTime Server timestamp (ms) from the latest state, if any.
 * @returns Client clock minus server clock in milliseconds.
 */
export function useClockSkew(serverTime: number | null | undefined): number {
  return useMemo(() => (serverTime ? Date.now() - serverTime : 0), [serverTime]);
}
