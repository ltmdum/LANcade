/**
 * Common props passed to all game components from plugins.
 */
export interface GameProps {
  /** Current player's ID */
  playerId: string;
  /** Current player's name */
  playerName: string;
  /** Access key parsed from the invite URL (player or Game Master). */
  accessKey: string;
  /** Whether the current user is a Game Master */
  isGameMaster: boolean;
  /** Whether the current user is actively playing the round. */
  isParticipating: boolean;
  /** Callback to show/hide the config panel */
  setShowConfig: (show: boolean) => void;
}
