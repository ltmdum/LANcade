import { clearCustomCategories } from '@lancade/shared';
import type { PlayerStore } from '../shared/stores/player-store.js';
import type { SessionStore } from '../shared/stores/session-store.js';
import type { GameMasterRole } from './game-master-role.js';
import type { Presence } from './presence.js';
import type { WaitingPlayers } from './waiting-players.js';
import type { PlayerColours } from './player-colours.js';

/** How long the server must have nobody connected before the session resets. */
export const RESET_WHEN_EMPTY_AFTER_MS = 10 * 60_000;

/** Everything a session remembers that a reset forgets. */
export interface SessionParts {
  playerStore: Pick<PlayerStore, 'clear'>;
  waitingPlayers: Pick<WaitingPlayers, 'clear'>;
  presence: Pick<Presence, 'clear'>;
  sessionStore: Pick<SessionStore, 'clear'>;
  gameMasterRole: Pick<GameMasterRole, 'reset'>;
  playerColours: Pick<PlayerColours, 'clear'>;
}

/**
 * Resets the session once nobody has been connected for a while, so whoever
 * arrives next starts fresh instead of seeing medals from people who have gone.
 * A reset forgets the players, waiting players, medals, used words, custom
 * categories, players' colours and who the Game Master is. Only a session
 * someone has connected to resets: an untouched one is already fresh.
 */
export interface EmptySessionReset {
  /**
   * Record how many live connections there are, and reset the session if it
   * has been empty long enough. Call about once a second.
   * @param connections Number of live connections.
   * @returns True if the session was just reset.
   */
  tick(connections: number): boolean;
}

/**
 * Create the empty-session reset for a server session.
 * @param options A clock (which tests replace), how long the server must be
 *   empty, the session's parts, and what else resetting does, such as going
 *   back to the default game.
 * @returns Empty-session reset.
 */
export function createEmptySessionReset(options: {
  now?: () => number;
  afterMs?: number;
  session: SessionParts;
  onReset: () => void;
}): EmptySessionReset {
  const now = options.now ?? Date.now;
  const afterMs = options.afterMs ?? RESET_WHEN_EMPTY_AFTER_MS;
  let used = false;
  let emptySince: number | null = null;

  /**
   * Forget everything the session remembers.
   */
  function reset(): void {
    const { session } = options;
    session.playerStore.clear();
    session.waitingPlayers.clear();
    session.presence.clear();
    session.sessionStore.clear();
    session.playerColours.clear();
    clearCustomCategories();
    session.gameMasterRole.reset();
    options.onReset();
  }

  function tick(connections: number): boolean {
    if (connections > 0) {
      used = true;
      emptySince = null;
      return false;
    }
    if (!used) return false;
    emptySince ??= now();
    if (now() - emptySince < afterMs) return false;
    used = false;
    emptySince = null;
    reset();
    return true;
  }

  return { tick };
}
