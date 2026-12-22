import { PlayerStore } from '../shared/stores/player-store.js';
import type { SessionStore } from '../shared/stores/session-store.js';
import type { GameAbout, LifecycleStage } from '@lancade/shared';
import type { Clock } from '../shared/utils/clock.js';

/**
 * Options passed to a game factory when creating a new game instance.
 */
export interface GameFactoryOptions {
  /**
   * Where the game reads the time and sets timers, instead of `Date.now` and
   * the global timers; the real clock when absent.
   */
  clock?: Clock;
  clientGraceMs: number;
  onStateChange: () => void;
  playerStore: PlayerStore;
  sessionStore: SessionStore;
}

/**
 * Base interface that all game instances must implement.
 * Server.ts interacts with games only through this interface.
 */
export interface BaseGame {
  /** Get the current game state for broadcasting to clients */
  getState(): unknown;
  
  /**
   * Get the game's lifecycle stage: where it is in its run, in terms every
   * game shares. The host reads this, never the game's own phase names.
   */
  getLifecycleStage(): LifecycleStage;

  /** Handle a player joining the game */
  joinPlayer(payload: { name?: string; playerId?: string }): {
    ok: boolean;
    playerId?: string;
    name?: string;
    error?: string;
  };
  
  /**
   * The players the game can't move on without right now: those who still
   * have to act before the current step can end, such as the player whose
   * turn it is or those who haven't voted. Leave out anyone a timer will
   * move past, and anyone whose waiting is part of play. The host marks a
   * player inactive once the game has waited on them for a while, and only
   * then lets the Game Master eject them mid-round.
   * @returns Player identifiers, empty when the game waits on nobody.
   */
  getWaitingOn(): string[];

  /**
   * Take an ejected player out of the game. The host has already removed
   * them from the player store, so the game sees only the players who remain.
   * Drop every trace of them that would otherwise show as "Unknown", such as
   * their score. During a round, the host only ejects a player the game has
   * been waiting on; carry on without them, or end the round if the game
   * can't continue.
   * @param playerId The ejected player's identifier.
   * @returns True only if ejecting them ended the round early, with no
   *   points. A round that simply finishes because nobody else is left to
   *   wait on doesn't count.
   */
  removePlayer(playerId: string): boolean;

  /** Submit a word during gameplay */
  submitWord(playerId: string, word: string, category?: string): {
    ok: boolean;
    reason?: string;
  };
  
  /** Signal that a player has finished their round (for timed games) */
  finishRound?: (playerId: string, roundId: number) => {
    ok: boolean;
    reason?: string;
  };
  
  /** Submit votes during the voting phase */
  submitVotes(playerId: string, votes: unknown): {
    ok: boolean;
    reason?: string;
  };
  
  /** Start a new round with the given duration */
  startRound(durationMs: number): {
    ok: boolean;
    roundId?: number;
    letter?: string;
  };
  
  /** Select a single category (for games that support it) */
  selectCategory?: (category: string) => {
    ok: boolean;
    category?: string;
    reason?: string;
  };
  
  /** Select a random category (for games that support it) */
  selectRandomCategory?: () => {
    ok: boolean;
    category?: string;
    reason?: string;
  };
  
  /** Select multiple categories (for games that support it) */
  selectCategories?: (categories: string[]) => {
    ok: boolean;
    categories?: string[];
    reason?: string;
  };
  
  /** Select random categories (for games that support it) */
  selectRandomCategories?: (count?: number) => {
    ok: boolean;
    categories?: string[];
    reason?: string;
  };

  /** Add a custom category to the game's category list */
  addCategory?: (category: string) => {
    ok: boolean;
    category?: string;
    reason?: string;
  };

  /** End the current game/round early (Game Master action) */
  endGame?: () => {
    ok: boolean;
    reason?: string;
  };

  /** Handle a generic game-specific action from a player */
  handleAction?: (playerId: string, action: unknown) => {
    ok: boolean;
    reason?: string;
  };

  /** Update game-specific settings from the Game Master panel */
  updateSettings?: (settings: Record<string, number>) => {
    ok: boolean;
    reason?: string;
  };

  /**
   * Returns the olympics podium if the game is in a finished state, or null.
   *
   * The podium is a list of groups: [[1st place names], [2nd place names], [3rd place names]].
   * Each inner array holds tied players. Only players who scored > 0 (or solved for 5LW)
   * should be included. Return null if the game has not finished or does not support olympics.
   */
  getOlympicsResult?: () => {
    podium: string[][];
    playerCount: number;
  } | null;

  /** Clean up timers and resources when the game instance is being replaced */
  dispose?: () => void;
}

/**
 * Metadata about a game plugin, used for display and registration.
 */
export interface GameDefinition {
  /** Unique identifier for the game (used in config and API) */
  id: string;
  /** Human-readable name for the game */
  name: string;
  /**
   * Milliseconds of pre-round 3-2-1-GO countdown before the round clock
   * starts. Absent or 0 starts rounds immediately.
   */
  startCountdownMs?: number;
  /**
   * Fewest players the game can be played with; 1 when absent. The host won't
   * start a round with fewer, and ends the game if an ejection leaves fewer.
   */
  minPlayers?: number;
  /** Most players the game takes, counting waiting players. Absent means no limit. */
  maxPlayers?: number;
  /** What hosts and players are told about the game before they play it. */
  about: GameAbout;
  /** Factory function to create a new game instance */
  factory: (options: GameFactoryOptions) => BaseGame;
}

/**
 * A game plugin exports this interface to register itself.
 */
export interface GamePlugin {
  /** The game definition including id, name, and factory */
  definition: GameDefinition;
}
