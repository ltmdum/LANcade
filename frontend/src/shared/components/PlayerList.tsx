import { useState } from 'react';
import { Panel } from './Panel';
import { PlayerAvatar } from './PlayerAvatar';
import { ConfirmDialog } from './ConfirmDialog';
import { ejectPlayer } from '../utils/api';
import type { PlayerInfo } from '@lancade/shared';
import './PlayerList.css';

/** What the confirmation before an ejection says. */
export interface EjectConfirmation {
  title: string;
  message?: string;
}

interface PlayerListProps {
  players: PlayerInfo[];
  /** Panel heading; "Players" by default. */
  title?: string;
  accessKey?: string;
  onUnauthorized?: () => void;
  /**
   * Ask the Game Master to confirm before ejecting someone. Without it, Eject
   * ejects straight away.
   */
  confirmEject?: (name: string) => EjectConfirmation;
  /** Ids of players to mark as offline. */
  offlineIds?: string[];
  /** Each player's colour, by ID. */
  colours?: Record<string, number>;
}

interface PlayerListItemProps {
  player: PlayerInfo;
  colour?: number;
  offline: boolean;
  canEject: boolean;
  ejecting: boolean;
  onEject: () => void;
}

/**
 * One player in the list, with an Eject button for the Game Master.
 * @param props Player list item props.
 * @returns Player list item element.
 */
function PlayerListItem({ player, colour, offline, canEject, ejecting, onEject }: PlayerListItemProps) {
  return (
    <li className="player-list-item">
      <span className="player-list-name">
        <PlayerAvatar name={player.name} colour={colour} />
        <span className="name-cut">{player.name}</span>
        {offline && <span className="player-list-offline">Offline</span>}
      </span>
      {canEject && (
        <button type="button" className="player-list-eject" onClick={onEject} disabled={ejecting}>
          {ejecting ? '...' : 'Eject'}
        </button>
      )}
    </li>
  );
}

/**
 * List players with optional Game Master eject controls.
 * @param props Player list props.
 * @returns Player list element.
 */
export function PlayerList({
  players,
  title = 'Players',
  accessKey,
  onUnauthorized,
  confirmEject,
  offlineIds = [],
  colours = {},
}: PlayerListProps) {
  const [ejecting, setEjecting] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<PlayerInfo | null>(null);

  /**
   * Eject a player via the Game Master API.
   * @param playerId Player identifier.
   */
  async function handleEject(playerId: string) {
    if (!accessKey) return;
    setEjecting(playerId);
    try {
      const { response } = await ejectPlayer(playerId, accessKey);
      if (response.status === 401 && onUnauthorized) {
        onUnauthorized();
      }
    } catch {
      // Ignore errors
    } finally {
      setEjecting(null);
    }
  }

  /**
   * Eject a player, asking first when a confirmation is needed.
   * @param player The player to eject.
   */
  function requestEject(player: PlayerInfo) {
    if (confirmEject) setConfirming(player);
    else handleEject(player.id);
  }

  const confirmation = confirming && confirmEject ? confirmEject(confirming.name) : null;

  return (
    <Panel title={title}>
      {players.length > 0 ? (
        <ul className="player-list">
          {players.map((player) => (
            <PlayerListItem
              key={player.id}
              player={player}
              colour={colours[player.id]}
              offline={offlineIds.includes(player.id)}
              canEject={!!accessKey}
              ejecting={ejecting === player.id}
              onEject={() => requestEject(player)}
            />
          ))}
        </ul>
      ) : (
        <p className="player-list-empty">No players yet.</p>
      )}
      <ConfirmDialog
        isOpen={!!confirmation}
        title={confirmation?.title ?? ''}
        message={confirmation?.message}
        danger
        onConfirm={() => {
          if (confirming) handleEject(confirming.id);
          setConfirming(null);
        }}
        onCancel={() => setConfirming(null)}
      />
    </Panel>
  );
}
