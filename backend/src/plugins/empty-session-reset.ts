import { clearCustomCategories } from '../shared/stores/categories.js';
import type { PlayerStore } from '../shared/stores/player-store.js';
import type { SessionStore } from '../shared/stores/session-store.js';
import type { GameMasterRole } from './game-master-role.js';
import { OFFLINE_AFTER_MS, type Presence } from './presence.js';
import type { WaitingPlayers } from './waiting-players.js';
import type { PlayerColours } from './player-colours.js';
import { realClock, type Clock } from '../shared/utils/clock.js';

/** How long the server must have no device connected before the session resets. */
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
 * Resets the session once no device has been connected for a while, so whoever
 * arrives next starts fresh instead of seeing medals from people who have gone.
 * A device counts as connected until it has sent no heartbeat for
 * OFFLINE_AFTER_MS: a phone that leaves the Wi-Fi can leave its live
 * connection open for many minutes, so open connections aren't counted.
 * A reset forgets the players, waiting players, medals, used words, custom
 * categories, players' colours and who the Game Master is. Only a session
 * a device has visited resets: an untouched one is already fresh.
 */
export interface EmptySessionReset {
  /**
   * Record that a device is still there. Call for every heartbeat.
   */
  heartbeat(): void;

  /**
   * Reset the session if it has been empty long enough. Call about once a second.
   * @returns True if the session was just reset.
   */
  tick(): boolean;
}

/**
 * Create the empty-session reset for a server session.
 * @param options The clock (the real one by default), how long the server must be
 *   empty, the session's parts, and what else resetting does, such as going
 *   back to the default game.
 * @returns Empty-session reset.
 */
export function createEmptySessionReset(options: {
  clock?: Pick<Clock, 'now'>;
  afterMs?: number;
  session: SessionParts;
  onReset: () => void;
}): EmptySessionReset {
  const clock = options.clock ?? realClock;
  const now = () => clock.now();
  const afterMs = options.afterMs ?? RESET_WHEN_EMPTY_AFTER_MS;
  let lastHeartbeat: number | null = null;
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

  function tick(): boolean {
    if (lastHeartbeat === null) return false;
    if (now() - lastHeartbeat < OFFLINE_AFTER_MS) {
      emptySince = null;
      return false;
    }
    emptySince ??= now();
    if (now() - emptySince < afterMs) return false;
    lastHeartbeat = null;
    emptySince = null;
    reset();
    return true;
  }

  return {
    heartbeat: () => {
      lastHeartbeat = now();
    },
    tick,
  };
}
