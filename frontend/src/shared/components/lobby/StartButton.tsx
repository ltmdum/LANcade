import { useEffect, useState } from 'react';
import { startRound } from '../../utils/api';

interface StartButtonProps {
  /** What the button says, e.g. "Play Multicat". */
  label: string;
  /** Whether its game is the next game on the server, so it can start straight away. */
  ready: boolean;
  /** Make its game the next game; resolves true once the server has it. */
  onChoose: () => Promise<boolean>;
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
 * Play a game, with the reason underneath when it can't start yet. A game that isn't the next game
 * yet is chosen first, and starts as soon as the server has it.
 * @param props What it says, whether its game is the next game, how to choose it, the access key,
 *   round length, any reason not to start, and callbacks.
 * @returns Start button element.
 */
export function StartButton({ label, ready, onChoose, accessKey, durationMs, blockedBy, onUnauthorized, onStarted }: StartButtonProps) {
  const [error, setError] = useState('');
  const [choosing, setChoosing] = useState(false);

  /** Start the next game. */
  async function start() {
    try {
      const { response } = await startRound(durationMs, accessKey);
      if (response.status === 401) onUnauthorized();
      else if (response.ok) onStarted();
      else setError('Could not start. Try again.');
    } catch {
      setError('Could not start. Try again.');
    }
  }

  /** Start, or choose the game first and start once the server has it. */
  async function handlePress() {
    setError('');
    if (ready) await start();
    else if (await onChoose()) setChoosing(true);
  }

  useEffect(() => {
    if (!choosing || !ready) return;
    setChoosing(false);
    start();
  }, [choosing, ready]);

  return (
    <div className="lobby-section start-button">
      <button type="button" className="lobby-primary" onClick={handlePress} disabled={!!blockedBy || choosing}>{label}</button>
      {blockedBy && <p className="lobby-hint">{blockedBy}</p>}
      {error && <p className="lobby-error" role="alert">{error}</p>}
    </div>
  );
}
