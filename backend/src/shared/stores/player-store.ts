import crypto from 'crypto';
import type { PlayerInfo } from '@lancade/shared';
import { clockOf, type Clock } from '../utils/clock.js';

/** The outcome of joining: the player, or why they couldn't join. */
export type JoinPlayerResult =
  | { ok: true; playerId: string; name: string }
  | { ok: false; error: string };

export interface Player {
  id: string;
  name: string;
  joinedAt: number;
  lastSeen: number;
}

export interface JoinPlayerPayload {
  name?: string;
  /**
   * An existing player's ID to update, or the ID to give a new player. Only
   * the server assigns IDs to new players; it never passes on one a device
   * made up.
   */
  playerId?: string;
}

export interface PlayerStore {
  listPlayers(): PlayerInfo[];
  getPlayerName(playerId: string): string;
  hasPlayer(playerId: string): boolean;
  getPlayerIds(): string[];
  joinPlayer(payload: JoinPlayerPayload): JoinPlayerResult;
  removePlayer(playerId: string): boolean;
  /** Forget every player, and removed players' names, as when the session resets. */
  clear(): void;
}

/**
 * Create a new random player ID.
 * @returns A 16-character hex ID.
 */
export function createPlayerId(): string {
  return crypto.randomBytes(8).toString('hex');
}

/**
 * Create an in-memory player store for tracking joined players.
 * @param options The clock; the real one by default.
 * @returns Player store instance.
 */
export function createPlayerStore(options: { clock?: Pick<Clock, 'now'> } = {}): PlayerStore {
  const clock = clockOf(options);
  const players = new Map<string, Player>();
  /** Names of removed players, so a round's results can still name them. */
  const removedNames = new Map<string, string>();

  /**
   * List players sorted by name for display.
   * @returns Player info list.
   */
  function listPlayers(): PlayerInfo[] {
    return Array.from(players.values())
      .map((player) => ({ id: player.id, name: player.name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  /**
   * Get a player's name, or a removed player's last name, or a fallback.
   * @param playerId Player identifier.
   * @returns Player name or "Unknown".
   */
  function getPlayerName(playerId: string): string {
    return players.get(playerId)?.name ?? removedNames.get(playerId) ?? 'Unknown';
  }

  /**
   * Check if a player is in the store.
   * @param playerId Player identifier.
   * @returns True when the player exists.
   */
  function hasPlayer(playerId: string): boolean {
    return players.has(playerId);
  }

  /**
   * Get all player IDs in the store.
   * @returns Array of player IDs.
   */
  function getPlayerIds(): string[] {
    return Array.from(players.keys());
  }

  /**
   * Remove a player from the store, remembering their name.
   * @param playerId Player identifier.
   * @returns True if a player was removed.
   */
  function removePlayer(playerId: string): boolean {
    const player = players.get(playerId);
    if (!player) return false;
    removedNames.set(playerId, player.name);
    return players.delete(playerId);
  }

  /**
   * Join a player, enforcing name validation and uniqueness.
   * @param payload Join request payload.
   * @returns Result payload with IDs or errors.
   */
  function joinPlayer(payload: JoinPlayerPayload): JoinPlayerResult {
    const name = payload.name ? payload.name.trim() : '';
    if (!name) {
      return { ok: false, error: 'name_required' };
    }

    const nameTaken = Array.from(players.values()).some(
      (player) => player.name.toLowerCase() === name.toLowerCase() && player.id !== payload.playerId
    );
    if (nameTaken) {
      return { ok: false, error: 'name_taken' };
    }

    if (payload.playerId && players.has(payload.playerId)) {
      const player = players.get(payload.playerId)!;
      player.name = name;
      player.lastSeen = clock.now();
      return { ok: true, playerId: player.id, name: player.name };
    }

    const playerId = payload.playerId ?? createPlayerId();
    const player: Player = {
      id: playerId,
      name,
      joinedAt: clock.now(),
      lastSeen: clock.now(),
    };
    players.set(playerId, player);
    return { ok: true, playerId, name };
  }

  return {
    listPlayers,
    getPlayerName,
    hasPlayer,
    getPlayerIds,
    joinPlayer,
    removePlayer,
    clear: () => {
      players.clear();
      removedNames.clear();
    },
  };
}
