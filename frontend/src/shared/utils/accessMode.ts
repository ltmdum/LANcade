export type AccessMode = 'gameMaster' | 'player' | 'none';

export interface AccessInfo {
  mode: AccessMode;
  key: string;
}

/**
 * Parse the current URL pathname into an access mode and key.
 * Recognises `/gm/<key>` (Game Master) and `/p/<key>` (player). Anything else
 * is treated as `none`, meaning the user needs an invite link.
 * @param pathname Window location pathname.
 * @returns Parsed access info.
 */
export function parseAccess(pathname: string): AccessInfo {
  const gameMasterMatch = pathname.match(/^\/gm\/([^/?#]+)\/?$/);
  if (gameMasterMatch) {
    return { mode: 'gameMaster', key: gameMasterMatch[1] };
  }
  const playerMatch = pathname.match(/^\/p\/([^/?#]+)\/?$/);
  if (playerMatch) {
    return { mode: 'player', key: playerMatch[1] };
  }
  return { mode: 'none', key: '' };
}

/**
 * Whether the page is shown inside a host app (such as the mobile app), which
 * marks its link with `?inApp`. The app is already installed there, so the
 * page doesn't advertise it.
 * @param search Window location search string.
 * @returns True inside a host app.
 */
export function isInApp(search: string): boolean {
  return new URLSearchParams(search).has('inApp');
}

/**
 * The full link players join with, on the address this page was opened from.
 * @param origin Window location origin.
 * @param joinPath The join link's path from the server.
 * @returns Join link.
 */
export function joinUrl(origin: string, joinPath: string): string {
  return `${origin}${joinPath}`;
}
