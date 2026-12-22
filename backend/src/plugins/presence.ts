import type { BaseGame } from './types.js';
import { realClock, type Clock } from '../shared/utils/clock.js';

/** How long the game must wait on a player before they count as inactive. */
export const INACTIVE_AFTER_MS = 15_000;

/** How long a device can go without a heartbeat before its player counts as offline. */
export const OFFLINE_AFTER_MS = 15_000;

/**
 * Who is holding the game up and whose device has gone quiet. A player is
 * inactive once the game has waited on them for INACTIVE_AFTER_MS, and
 * offline once their device has sent no heartbeat for OFFLINE_AFTER_MS.
 * Neither ever removes anyone; they tell the Game Master who they may eject.
 */
export interface Presence {
  /**
   * Bring the inactive and offline players up to date. Call this whenever
   * the game changes and about once a second, so players are marked on time.
   * @param game The current game, which says who it is waiting on.
   * @param playerIds Everyone in the session: players and waiting players.
   * @returns True if anyone became, or stopped being, inactive or offline.
   */
  track(game: BaseGame, playerIds: string[]): boolean;

  /**
   * Record that a player's device is still there.
   * @param playerId Player identifier.
   */
  heartbeat(playerId: string): void;

  /**
   * Whether a player was inactive when last tracked.
   * @param playerId Player identifier.
   * @returns True if inactive.
   */
  isInactive(playerId: string): boolean;

  /**
   * Whether a player was offline when last tracked.
   * @param playerId Player identifier.
   * @returns True if offline.
   */
  isOffline(playerId: string): boolean;

  /**
   * The players who were inactive when last tracked.
   * @returns Player identifiers, sorted.
   */
  inactive(): string[];

  /**
   * The players who were offline when last tracked.
   * @returns Player identifiers, sorted.
   */
  offline(): string[];

  /**
   * Forget everyone, as when the session resets.
   */
  clear(): void;
}

/**
 * Create the presence tracker for a server session.
 * @param options The clock; the real one by default.
 * @returns Presence tracker.
 */
export function createPresence(options: { clock?: Pick<Clock, 'now'> } = {}): Presence {
  const clock = options.clock ?? realClock;
  const now = () => clock.now();
  const waitedOnSince = new Map<string, number>();
  const lastSeen = new Map<string, number>();
  let inactiveIds: string[] = [];
  let offlineIds: string[] = [];

  /**
   * Keep a timestamp map's keys in line with a set of ids: drop ids that have
   * left, and start new ones at the given time.
   * @param times Timestamps by player id.
   * @param ids The ids that should be present.
   * @param time Timestamp for ids not seen before.
   */
  function syncKeys(times: Map<string, number>, ids: Set<string>, time: number): void {
    for (const id of times.keys()) {
      if (!ids.has(id)) times.delete(id);
    }
    for (const id of ids) {
      if (!times.has(id)) times.set(id, time);
    }
  }

  /**
   * The ids whose timestamp is at least a given age.
   * @param times Timestamps by player id.
   * @param time Current time.
   * @param age Minimum age in milliseconds.
   * @returns Player identifiers, sorted.
   */
  function olderThan(times: Map<string, number>, time: number, age: number): string[] {
    return Array.from(times)
      .filter(([, since]) => time - since >= age)
      .map(([id]) => id)
      .sort();
  }

  function track(game: BaseGame, playerIds: string[]): boolean {
    const time = now();
    syncKeys(waitedOnSince, new Set(game.getWaitingOn()), time);
    syncKeys(lastSeen, new Set(playerIds), time);
    const nextInactive = olderThan(waitedOnSince, time, INACTIVE_AFTER_MS);
    const nextOffline = olderThan(lastSeen, time, OFFLINE_AFTER_MS);
    const changed = nextInactive.join() !== inactiveIds.join() || nextOffline.join() !== offlineIds.join();
    inactiveIds = nextInactive;
    offlineIds = nextOffline;
    return changed;
  }

  function heartbeat(playerId: string): void {
    lastSeen.set(playerId, now());
  }

  return {
    track,
    heartbeat,
    isInactive: (playerId) => inactiveIds.includes(playerId),
    isOffline: (playerId) => offlineIds.includes(playerId),
    inactive: () => inactiveIds,
    offline: () => offlineIds,
    clear: () => {
      waitedOnSince.clear();
      lastSeen.clear();
      inactiveIds = [];
      offlineIds = [];
    },
  };
}
