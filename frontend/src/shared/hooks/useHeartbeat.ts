import { useEffect } from 'react';
import { sendHeartbeat } from '../utils/api';

/** How often a page tells the host its device is still there. */
export const HEARTBEAT_INTERVAL_MS = 5000;

/**
 * Tell the host every few seconds that this device is still there, so a
 * player whose device goes quiet can be shown as offline.
 * @param accessKey Access key from the invite URL; nothing is sent without one.
 * @param playerId The id this device holds, or empty before it joins.
 */
export function useHeartbeat(accessKey: string, playerId: string): void {
  useEffect(() => {
    if (!accessKey) return undefined;
    sendHeartbeat(accessKey, playerId);
    const timer = setInterval(() => sendHeartbeat(accessKey, playerId), HEARTBEAT_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [accessKey, playerId]);
}
