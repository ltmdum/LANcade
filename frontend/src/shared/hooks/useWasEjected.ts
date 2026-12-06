import { useEffect, useRef, useState } from 'react';

/**
 * Whether the Game Master has ejected this device's player: they were a player or
 * waiting player, and the server now knows them as neither. Stays true until
 * they join again.
 * @param playerId The id this device holds, or empty when it holds none.
 * @param isInGame Whether the server lists them as a player or waiting player.
 * @param hasState Whether a server state has arrived yet.
 * @returns True once they have been ejected.
 */
export function useWasEjected(playerId: string, isInGame: boolean, hasState: boolean): boolean {
  const wasInGame = useRef(false);
  const [ejected, setEjected] = useState(false);

  useEffect(() => {
    if (!hasState) return;
    if (isInGame) {
      wasInGame.current = true;
      setEjected(false);
    } else if (wasInGame.current && playerId) {
      wasInGame.current = false;
      setEjected(true);
    }
  }, [playerId, isInGame, hasState]);

  return ejected;
}
