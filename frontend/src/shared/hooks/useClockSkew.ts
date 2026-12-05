import { useMemo, useRef } from 'react';

/**
 * Estimate how far this client's clock is ahead of the server's clock.
 * Updates can only arrive late, which makes the client look further ahead
 * than it is, so the smallest difference seen is the most accurate. A page
 * waking from sleep reads old updates, and those must not skew countdowns.
 * Add the result to a server timestamp to get the same moment in client time.
 * @param serverTime Server timestamp (ms) from the latest state, if any.
 * @returns Client clock minus server clock in milliseconds.
 */
export function useClockSkew(serverTime: number | null | undefined): number {
  const smallest = useRef(Infinity);
  return useMemo(() => {
    if (!serverTime) return 0;
    smallest.current = Math.min(smallest.current, Date.now() - serverTime);
    return smallest.current;
  }, [serverTime]);
}
