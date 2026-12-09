import type { PlayerInfo } from '@lancade/shared';
import { Panel } from './Panel';
import { PlayerChips } from './lobby/PlayerChips';
import { useLobbyRequests } from './lobby/useLobbyRequests';
import { usePlayerColours } from '../hooks/usePlayerColours';
import './WaitingToJoin.css';

interface WaitingToJoinProps {
  /** People who joined during the game and will be dealt in next round. */
  players: PlayerInfo[];
  /** Who among them has gone quiet. */
  offlineIds: string[];
  /** Game Master access key. */
  accessKey: string;
  /** Called when the access key is refused. */
  onUnauthorized: () => void;
}

/**
 * The people waiting to join, which only the Game Master sees during a game: chips in their
 * colours, like the lobby. Tapping one shows Eject, which ejects them straight away.
 * @param props The waiting players and how to eject them.
 * @returns Waiting to Join panel.
 */
export function WaitingToJoin({ players, offlineIds, accessKey, onUnauthorized }: WaitingToJoinProps) {
  const colours = usePlayerColours();
  const { eject, problem } = useLobbyRequests(accessKey, onUnauthorized);
  return (
    <Panel title="Waiting to Join">
      <PlayerChips players={players} colours={colours} offlineIds={offlineIds} onEject={eject} />
      {problem && <p className="waiting-to-join-error" role="alert">{problem}</p>}
    </Panel>
  );
}
