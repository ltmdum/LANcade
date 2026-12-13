import { createContext, useContext } from 'react';

/**
 * Whether the server runs on an offline host (`OFFLINE_HOST=true`): phones reach it over a
 * network with no internet.
 */
export const OfflineHostContext = createContext(false);

/**
 * Whether the page comes from an offline host.
 * @returns True on an offline host.
 */
export function useOfflineHost(): boolean {
  return useContext(OfflineHostContext);
}
