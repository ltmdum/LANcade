import { useState } from 'react';
import { startRound } from '../../utils/api';

interface StartButtonProps {
  accessKey: string;
  /** How long a round lasts, sent with Start. */
  durationMs: number;
  /** Why the game can't start yet, or "" when it can. */
  blockedBy: string;
  onUnauthorized: () => void;
  onStarted: () => void;
}

/**
 * Who's still needed before a game can start.
 * @param gameName The game's name.
 * @param playerCount How many players are here.
 * @param minPlayers The fewest the game can be played with.
 * @param needsYourName Whether the Game Master plays but hasn't joined yet.
 * @returns Why the game can't start yet, or "" when it can.
 */
export function startBlockedBy(gameName: string, playerCount: number, minPlayers: number, needsYourName: boolean): string {
  if (needsYourName) return 'Add your name above to play, or switch to Watching';
  const short = minPlayers - playerCount;
  if (short > 0) return `${gameName} needs ${short} more player${short === 1 ? '' : 's'}`;
  return '';
}

/**
 * Start, with the reason underneath when the game can't start yet.
 * @param props The access key, round length, any reason not to start, and callbacks.
 * @returns Start button element.
 */
export function StartButton({ accessKey, durationMs, blockedBy, onUnauthorized, onStarted }: StartButtonProps) {
  const [error, setError] = useState('');

  async function handleStart() {
    setError('');
    try {
      const { response } = await startRound(durationMs, accessKey);
      if (response.status === 401) onUnauthorized();
      else if (response.ok) onStarted();
      else setError('Could not start. Try again.');
    } catch {
      setError('Could not start. Try again.');
    }
  }

  return (
    <div className="lobby-section">
      <button type="button" className="lobby-primary" onClick={handleStart} disabled={!!blockedBy}>Start</button>
      {blockedBy && <p className="lobby-hint">{blockedBy}</p>}
      {error && <p className="lobby-error" role="alert">{error}</p>}
    </div>
  );
}
