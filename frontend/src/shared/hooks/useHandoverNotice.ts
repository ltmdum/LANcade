import { useEffect, useState } from 'react';

const BECAME_GAME_MASTER_KEY = 'becameGameMaster';

/**
 * Remember, for the Game Master page about to load, that this player has just
 * taken over as Game Master.
 */
export function markBecameGameMaster(): void {
  sessionStorage.setItem(BECAME_GAME_MASTER_KEY, '1');
}

/**
 * The one-off notice after a take-over: "You're now the Game Master." on the new
 * Game Master's page, or "Alice is now the Game Master." on the player page the old
 * Game Master's link now leads to. Each shows once; a reload doesn't repeat it.
 * @param isGameMaster Whether this is the Game Master page.
 * @returns The notice, or null.
 */
export function useHandoverNotice(isGameMaster: boolean): string | null {
  const [notice] = useState(() => {
    if (isGameMaster) return sessionStorage.getItem(BECAME_GAME_MASTER_KEY) ? "You're now the Game Master." : null;
    const newGameMaster = new URLSearchParams(window.location.search).get('newGameMaster');
    return newGameMaster ? `${newGameMaster} is now the Game Master.` : null;
  });

  useEffect(() => {
    sessionStorage.removeItem(BECAME_GAME_MASTER_KEY);
    if (window.location.search.includes('newGameMaster=')) {
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, []);

  return notice;
}
