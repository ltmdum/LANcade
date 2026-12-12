import { useEffect } from 'react';
import type { AccessInfo } from '../utils/accessMode';
import { checkGameMasterKey } from '../utils/api';

/** Where a device keeps the Game Master key it last held. */
const GAME_MASTER_KEY = 'gameMasterKey';

/**
 * Give the Game Master role back to a device that comes back on the player
 * link, as on a beacon, which sends everyone to the player link. A Game
 * Master page remembers its key once the server accepts it; when the first
 * player becomes Game Master, a player page checks that key and opens the Game
 * Master link while it is still current, or forgets it once it isn't.
 * @param access The page's access mode and key.
 * @param connected Whether the server has accepted the page's key.
 * @param firstPlayerGameMaster Whether the first player to join becomes Game Master.
 */
export function useReturnToGameMaster(access: AccessInfo, connected: boolean, firstPlayerGameMaster: boolean): void {
  useEffect(() => {
    if (access.mode === 'gameMaster' && connected) localStorage.setItem(GAME_MASTER_KEY, access.key);
  }, [access, connected]);

  useEffect(() => {
    if (access.mode !== 'player' || !firstPlayerGameMaster) return undefined;
    const key = localStorage.getItem(GAME_MASTER_KEY);
    if (!key) return undefined;
    let cancelled = false;
    checkGameMasterKey(key).then((result) => {
      if (cancelled) return;
      if (result === 'current') window.location.replace(`/gm/${encodeURIComponent(key)}${window.location.search}`);
      if (result === 'stale') localStorage.removeItem(GAME_MASTER_KEY);
    });
    return () => {
      cancelled = true;
    };
  }, [access, firstPlayerGameMaster]);
}
