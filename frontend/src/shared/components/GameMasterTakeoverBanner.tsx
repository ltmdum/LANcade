import { useEffect, useRef, useState } from 'react';
import type { GameMasterTakeoverState } from '@lancade/shared';
import { claimTakeover, requestTakeover } from '../utils/api';
import { Notice } from './Notice';
import './GameMasterTakeoverBanner.css';

interface GameMasterTakeoverBannerProps {
  takeover: GameMasterTakeoverState;
  /** The current player viewing. */
  playerId: string;
  accessKey: string;
  /** Called with the new Game Master key once this player has taken over. */
  onBecameGameMaster: (gameMasterKey: string) => void;
}

/**
 * Lets a player take over as Game Master when the Game Master may be offline: offers it,
 * says who has asked, and once the request is granted, claims the new Game Master
 * key with the private token the request returned.
 * @param props Take-over state, the viewer and what to do once they are Game Master.
 * @returns Banner element, or null when there is nothing to show.
 */
export function GameMasterTakeoverBanner({ takeover, playerId, accessKey, onBecameGameMaster }: GameMasterTakeoverBannerProps) {
  const [token, setToken] = useState<string | null>(null);
  const sawOwnRequest = useRef(false);
  const { request } = takeover;

  /**
   * Try to swap the token for the Game Master key.
   * @param claimToken The token from the request.
   * @returns True once this player is Game Master.
   */
  async function claim(claimToken: string): Promise<boolean> {
    const { response, data } = await claimTakeover(claimToken, accessKey);
    if (response.ok) onBecameGameMaster(data.key);
    return response.ok;
  }

  /** Ask to take over, becoming Game Master at once if there was nobody to ask. */
  async function ask() {
    const { response, data } = await requestTakeover(playerId, accessKey);
    if (!response.ok) return;
    setToken(data.token);
    await claim(data.token);
  }

  useEffect(() => {
    if (!token) return;
    if (request?.playerId === playerId) {
      sawOwnRequest.current = true;
    } else if (sawOwnRequest.current && !request) {
      // The Game Master has answered, or the time to answer ran out.
      sawOwnRequest.current = false;
      claim(token).then((granted) => {
        if (!granted) setToken(null);
      });
    }
  }, [request, token, playerId, accessKey, onBecameGameMaster]);

  if (request?.playerId === playerId) return <Notice tone="warning">Asking the Game Master…</Notice>;
  if (request) return <Notice tone="warning">{request.name} has asked to take over.</Notice>;
  if (!takeover.available) return null;

  return (
    <button type="button" className="game-master-takeover-offer" onClick={ask}>
      {takeover.noGameMasterYet ? "There's no Game Master yet. Tap to become the Game Master." : 'The Game Master may be offline. Tap to take over.'}
    </button>
  );
}
