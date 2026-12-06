import { useEffect, useRef, useState } from 'react';

/**
 * Whether the Game Master has ejected this device's player: they were a player or
 * waiting player, and the server now knows them as neither. Stays true until
 * they join again. Leaving because the session reset is not an ejection.
 * @param playerId The id this device holds, or empty when it holds none.
 * @param isInGame Whether the server lists them as a player or waiting player.
 * @param sessionId The server's session, or undefined until a server state arrives.
 * @returns True once they have been ejected.
 */
export function useWasEjected(playerId: string, isInGame: boolean, sessionId: string | undefined): boolean {
  const wasInGame = useRef(false);
  const session = useRef<string | undefined>(undefined);
  const [ejected, setEjected] = useState(false);

  useEffect(() => {
    if (sessionId === undefined) return;
    if (session.current !== sessionId) {
      session.current = sessionId;
      wasInGame.current = isInGame;
      setEjected(false);
    } else if (isInGame) {
      wasInGame.current = true;
      setEjected(false);
    } else if (wasInGame.current && playerId) {
      wasInGame.current = false;
      setEjected(true);
    }
  }, [playerId, isInGame, sessionId]);

  return ejected;
}
