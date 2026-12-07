import React, { useId, useState } from 'react';
import { MAX_PLAYER_NAME_LENGTH } from '@lancade/shared';
import { Panel } from './Panel';
import { submitPlayerName } from '../utils/playerName';
import './JoinPanel.css';

interface JoinPanelProps {
  accessKey: string;
  playerName: string;
  setPlayerName: (name: string) => void;
  playerId: string;
  setPlayerId: (id: string) => void;
  title?: string;
  /** Text on the submit button. */
  submitLabel?: string;
}

/**
 * Player join form panel. Players authenticate via the access key embedded
 * in their invite URL, so only a display name is collected here.
 * @param props Join panel props.
 * @returns Join panel element.
 */
export function JoinPanel({
  accessKey,
  playerName,
  setPlayerName,
  playerId,
  setPlayerId,
  title = 'Join the Game',
  submitLabel = 'Join Game',
}: JoinPanelProps) {
  const [joinError, setJoinError] = useState('');
  const [joinStatus, setJoinStatus] = useState('');
  const baseId = useId();

  /**
   * Handle join form submission.
   * @param e Form submit event.
   */
  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    setJoinError('');
    setJoinStatus('');

    const result = await submitPlayerName(playerName, playerId, accessKey);
    if (!result.ok) {
      setJoinError(result.error);
      return;
    }
    setPlayerId(result.playerId);
    setPlayerName(result.name);
    setJoinStatus('Player profile saved.');
  }

  return (
    <Panel title={title}>
      <form onSubmit={handleJoin} className="join-panel-form">
        <div className="join-panel-field">
          <label className="join-panel-label" htmlFor={`${baseId}-player-name`}>
            Your Name
          </label>
          <input
            id={`${baseId}-player-name`}
            type="text"
            className="input"
            value={playerName}
            onChange={(e) => setPlayerName(e.target.value)}
            maxLength={MAX_PLAYER_NAME_LENGTH}
          />
        </div>
        {joinError && <p className="join-panel-error">{joinError}</p>}
        <button type="submit" className="join-panel-submit">
          {submitLabel}
        </button>
        {joinStatus && <p className="join-panel-status">{joinStatus}</p>}
      </form>
    </Panel>
  );
}
