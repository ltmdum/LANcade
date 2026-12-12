import { useEffect, useRef, useState } from 'react';
import { ANSWER_WITHIN_MS, type GameMasterTakeoverState } from '@lancade/shared';
import { claimTakeover, requestTakeover } from '../utils/api';
import { Notice } from './Notice';
import './lobby/GameMasterLobby.css';
import './GameMasterTakeoverBanner.css';

interface GameMasterTakeoverBannerProps {
  takeover: GameMasterTakeoverState;
  /** The current player viewing. */
  playerId: string;
  accessKey: string;
  /** Called with the new Game Master key once this player has taken over. */
  onBecameGameMaster: (gameMasterKey: string) => void;
  /** The Game Master's name, when they play. */
  gameMasterName?: string;
}

/**
 * Whether the take-over banner shows anything: an offer, or a request waiting for an answer.
 * @param takeover Take-over state from the server.
 * @returns True if it shows something.
 */
export function offersTakeover(takeover: GameMasterTakeoverState): boolean {
  return takeover.available || takeover.request !== null;
}

interface TakeoverCardProps {
  /** Accent when there's no Game Master yet, warning when they may be offline. */
  tone: 'accent' | 'warning';
  title: string;
  text: string;
  button: string;
  /** What the button does; left out while it can't be pressed. */
  onPress?: () => void;
}

/**
 * A card offering the Game Master role: what's happening, why it matters, and one button.
 * @param props The card's tone, words and what its button does.
 * @returns Card element.
 */
function TakeoverCard({ tone, title, text, button, onPress }: TakeoverCardProps) {
  return (
    <section className={`takeover-card takeover-card-${tone}`} aria-label={title}>
      <h2 className="takeover-title">{title}</h2>
      <p className="lobby-sub">{text}</p>
      <button type="button" className="lobby-primary" onClick={onPress} disabled={!onPress}>{button}</button>
    </section>
  );
}

/**
 * Lets a player take over as Game Master when the Game Master may be offline, or become it when
 * there's none yet: offers it in a card, says who has asked, and once the request is granted, claims the new Game Master
 * key with the private token the request returned.
 * @param props Take-over state, the viewer and what to do once they are Game Master.
 * @returns Banner element, or null when there is nothing to show.
 */
export function GameMasterTakeoverBanner({ takeover, playerId, accessKey, onBecameGameMaster, gameMasterName }: GameMasterTakeoverBannerProps) {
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

  if (request && request.playerId !== playerId) return <Notice tone="warning">{request.name} has asked to take over.</Notice>;
  if (!request && !takeover.available) return null;
  if (takeover.noGameMasterYet) {
    return <TakeoverCard tone="accent" title="No Game Master yet" button="Become the Game Master" onPress={ask}
      text="The Game Master picks the games and starts each round for everyone." />;
  }
  // The Game Master may have left without their connection closing, so don't promise they'll see the request.
  if (request?.playerId === playerId) {
    return <TakeoverCard tone="warning" title="The Game Master may be offline" button="Taking over…"
      text={`You'll take over in ${ANSWER_WITHIN_MS / 1000} seconds unless the Game Master says no.`} />;
  }
  return (
    <TakeoverCard tone="warning" title="The Game Master may be offline" onPress={ask} button="Take over as Game Master"
      text={`${gameMasterName ?? 'They'} ${gameMasterName ? "hasn't" : "haven't"} been seen for a while. You can take over so the games carry on.`} />
  );
}
