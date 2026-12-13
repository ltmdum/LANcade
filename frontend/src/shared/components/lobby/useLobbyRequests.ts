import { useCallback, useState } from 'react';
import { ejectPlayer, selectGame, updateGameSettings } from '../../utils/api';

/** The Game Master's requests from the lobby, and the last one's problem, if any. */
export interface LobbyRequests {
  problem: string;
  eject: (playerId: string) => void;
  /** Make a game the next game; resolves true once the server has it. */
  chooseGame: (gameId: string) => Promise<boolean>;
  changeSetting: (key: string, value: number) => void;
}

/**
 * Send the lobby's requests to the server, saying when one doesn't work.
 * @param accessKey Game Master access key.
 * @param onUnauthorized Called when the key is refused.
 * @returns The requests and the last problem.
 */
export function useLobbyRequests(accessKey: string, onUnauthorized: () => void): LobbyRequests {
  const [problem, setProblem] = useState('');

  const send = useCallback(async (request: Promise<{ response: Response }>, failure: string): Promise<boolean> => {
    setProblem('');
    try {
      const { response } = await request;
      if (response.status === 401) onUnauthorized();
      else if (!response.ok) setProblem(failure);
      return response.ok;
    } catch {
      setProblem(failure);
      return false;
    }
  }, [onUnauthorized]);

  return {
    problem,
    eject: (playerId) => send(ejectPlayer(playerId, accessKey), 'Could not eject them. Try again.'),
    chooseGame: (gameId) => send(selectGame(gameId, accessKey), 'Could not change the game. Try again.'),
    changeSetting: (key, value) => send(updateGameSettings({ [key]: value }, accessKey), 'Could not change that option. Try again.'),
  };
}
