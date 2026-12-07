import type { ReactNode } from 'react';
import type { GameState } from '@lancade/shared';

/**
 * Props passed to every game component.
 */
export interface GameComponentProps {
  /** Current server state */
  serverState: GameState;
  /** Current player's ID */
  playerId: string;
  /** Current player's name */
  playerName: string;
  /** Access key parsed from the invite URL (player or Game Master). */
  accessKey: string;
  /** Whether the current user is a Game Master */
  isGameMaster: boolean;
  /** Whether the current user is actively playing the round (false for non-playing Game Master). */
  isParticipating: boolean;
  /** Callback to show/hide config panel */
  setShowConfig: (show: boolean) => void;
}

/**
 * Configuration for a game plugin.
 */
export interface GamePluginConfig {
  /** Unique identifier for the game (must match backend) */
  id: string;
  /** Human-readable name for display */
  name: string;
  /** Short slogan or tagline for the game */
  slogan: string;
  /** Longer description explaining how the game works (shown in hover tooltips) */
  description: string;
  /** Step-by-step instructions for how to play (shown in info modal). Each entry has a bold heading and the explanation text. */
  instructions: { heading: string; text: string }[];
  /** The round timer's default length (optional if hideTimer is true) */
  defaultTimer?: {
    minutes: string;
    seconds: string;
  };
  /**
   * What the round timer is for, in plain English (e.g. "Time per round"). Shown as the
   * timer's row in the next game's options; games with hideTimer leave it out.
   */
  timerLabel?: string;
  /** Label for the join panel */
  joinPanelTitle: string;
  /** Whether the game has no round timer to set (defaults to false) */
  hideTimer?: boolean;
  /** Declarative game-specific Game Master settings, shown as rows in the next game's options */
  gameSettings?: GameSettingControl[];
  /** Whether this game participates in the cross-game shared word pool */
  sharesWordPool?: boolean;
  /** Whether this game participates in the session olympics medal system */
  olympics?: boolean;
  /**
   * Whether ejecting a player mid-round ends the round, so the Game Master is
   * warned before they eject. Games that carry on without them leave it out.
   */
  ejectingEndsRound?: boolean;
  /**
   * Play the pre-round countdown locally when a new round starts from the
   * Between rounds stage. For games whose later rounds start without the
   * Game Master Start button (and so without the server's countdown).
   */
  countdownBetweenRounds?: boolean;
}

/** An option within a select-type game setting. */
export interface GameSettingOption {
  label: string;
  value: number;
}

/** A setting shown as a row in the next game's options. */
export type GameSettingControl =
  | {
      /** Key used in the settings payload and server state. */
      key: string;
      /** Human-readable label. */
      label: string;
      /** Control type. */
      type: 'select';
      /** Available options. */
      options: GameSettingOption[];
      /** Default value. */
      defaultValue: number;
    }
  | {
      /** Key used in the settings payload and server state. */
      key: string;
      /** Human-readable label. */
      label: string;
      /** Control type. */
      type: 'duration';
      /** Default minutes value (defaults to '00'). */
      defaultMinutes?: string;
      /** Default seconds value (defaults to '30'). */
      defaultSeconds?: string;
      /** Multiplier to convert total seconds to the stored value. Defaults to 1 (seconds). Use 1000 for milliseconds. */
      valueMultiplier?: number;
    }
  | {
      /** Key used in the settings payload and server state; the value is 1 for on, 0 for off. */
      key: string;
      /** Human-readable label. */
      label: string;
      /** Control type. */
      type: 'switch';
      /** One line saying what turning it on does. */
      help: string;
      /** Default value: 1 for on, 0 for off. */
      defaultValue: 0 | 1;
    };

/**
 * A frontend game plugin that provides configuration and a render function.
 */
export interface GamePlugin {
  /** Game configuration */
  config: GamePluginConfig;
  
  /**
   * Check if this plugin can render for the given server state.
   * Used to match the correct game plugin to the current game state.
   */
  canRender: (serverState: GameState, gameId: string) => boolean;
  
  /**
   * Get the header category text to display during active play.
   * For single-category games, returns the category name.
   * For multi-category games, may return formatted list of categories.
   */
  getHeaderCategory: (serverState: GameState) => string;
  
  /**
   * Render the game component.
   */
  render: (props: GameComponentProps) => ReactNode;
}
