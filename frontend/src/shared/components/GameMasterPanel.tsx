import { Panel } from './Panel';
import { ejectPlayer } from '../utils/api';
import './GameMasterPanel.css';

interface GameMasterPanelProps {
  /** Game Master access key from the URL. */
  accessKey: string;
  /** Whether the Game Master has opted to play this game. */
  isPlaying: boolean;
  /** Toggle the Game Master participation flag. */
  setIsPlaying: (next: boolean) => void;
  /** Current player ID, if the Game Master has joined. */
  playerId: string;
  /** The name the Game Master is playing as, once they have joined. */
  playingAs?: string;
  /** Clear the local player identity (e.g. after self-eject). */
  clearPlayerIdentity: () => void;
}

/**
 * What the Play toggle currently means for the Game Master.
 * @param isPlaying Whether Play is on.
 * @param playingAs The name the Game Master is playing as, once they have joined.
 * @returns Status line under the toggle.
 */
function playStatus(isPlaying: boolean, playingAs: string | undefined): string {
  if (!isPlaying) return 'You will spectate. Toggle on to play the next game.';
  if (playingAs) return `You're playing as ${playingAs}.`;
  return 'You will join as a player. Enter your name below.';
}

/**
 * Game Master participation toggle. The Game Master is authenticated via the access key
 * in the URL, so this panel only chooses whether the Game Master participates as
 * a player or spectates.
 * @param props Game Master panel props.
 * @returns Game Master panel element.
 */
export function GameMasterPanel({
  accessKey,
  isPlaying,
  setIsPlaying,
  playerId,
  playingAs,
  clearPlayerIdentity,
}: GameMasterPanelProps) {
  /**
   * Toggle handler. When switching off and a player record exists, eject the
   * Game Master from the player list so they no longer appear as a participant.
   */
  async function handleToggle(next: boolean) {
    if (!next && playerId && accessKey) {
      try {
        await ejectPlayer(playerId, accessKey);
      } catch {
        // Local state still gets cleared below.
      }
      clearPlayerIdentity();
    }
    setIsPlaying(next);
  }

  return (
    <Panel title="Play or Watch">
      <label className="game-master-panel-toggle-row">
        <span className="game-master-panel-toggle-label">
          Play
        </span>
        <span className="game-master-panel-toggle">
          <input
            type="checkbox"
            checked={isPlaying}
            onChange={(e) => handleToggle(e.target.checked)}
          />
          <span className="game-master-panel-toggle-track">
            <span className="game-master-panel-toggle-thumb" />
          </span>
        </span>
      </label>
      <p className="game-master-panel-status">
        {playStatus(isPlaying, playingAs)}
      </p>
    </Panel>
  );
}
