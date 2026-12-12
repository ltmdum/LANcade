import { createContext, useContext } from 'react';

/**
 * Whether the server runs in captive-portal mode, on a beacon: the page is inside the phone's
 * Wi-Fi sign-in window, with no internet and no way out to the browser or other apps.
 */
export const CaptivePortalContext = createContext(false);

/**
 * Whether the page is in captive-portal mode.
 * @returns True on a beacon.
 */
export function useCaptivePortal(): boolean {
  return useContext(CaptivePortalContext);
}
