import { createContext, useContext } from 'react';

/**
 * Whether the server runs on a beacon (`BEACON=true`): the phone is on the beacon's
 * Wi-Fi, which has no internet.
 */
export const BeaconContext = createContext(false);

/**
 * Whether the page is in beacon mode.
 * @returns True on a beacon.
 */
export function useBeacon(): boolean {
  return useContext(BeaconContext);
}
