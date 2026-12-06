import type { EjectionNotice, LifecycleStage, PlayerInfo } from '@lancade/shared';
import { createPlayerId, type PlayerStore } from '../shared/stores/player-store.js';
import type { Presence } from './presence.js';
import type { BaseGame } from './types.js';

/** A join request whose name has already been validated. */
export interface JoinRequest {
  name: string;
  /** The ID the player's device already holds, if any. */
  playerId?: string;
}

/** The outcome of a join request. */
export type JoinOutcome =
  | { ok: true; playerId: string; name: string; waiting: boolean }
  | { ok: false; error: string };

/** The outcome of an ejection. */
export type EjectOutcome =
  | { ok: true }
  | { ok: false; error: 'player_not_found' | 'not_ejectable_now' };

/**
 * Whether a game can be played with this many players.
 * @param count Number of players.
 * @param minPlayers Fewest players the game needs.
 * @returns True if there are enough.
 */
export function hasEnoughPlayers(count: number, minPlayers = 1): boolean {
  return count >= minPlayers;
}

/**
 * Who may join the current game, and who is waiting to. Someone who joins
 * while a round is being played becomes a waiting player, and joins the game
 * once it leaves the playing stage, so no game ever has to deal with a player
 * arriving mid-round.
 */
export interface WaitingPlayers {
  /**
   * Join a player, or put them on the waiting list while a round is being
   * played. A device's ID is kept only if it belongs to a current or waiting
   * player; anyone else gets a new one.
   * @param game The current game.
   * @param request Validated name and the device's ID.
   * @param maxPlayers Most players the game takes, counting waiting players.
   * @returns The player's ID and whether they are waiting, or an error.
   */
  join(game: BaseGame, request: JoinRequest, maxPlayers?: number): JoinOutcome;

  /**
   * Join every waiting player to the game, unless a round is still being
   * played. Call this whenever the game changes; it does nothing otherwise.
   * @param game The current game.
   */
  admit(game: BaseGame): void;

  /**
   * Eject a current or waiting player. A waiting player can always be
   * ejected. A current player can be ejected by anyone in the lobby or once
   * the game is complete; while a round is being played, only if they are
   * inactive; and between rounds, only if they are offline. A current player
   * leaves the player store first, and then the game is told, so it sees
   * only the players who remain. If that leaves a game that is underway with
   * too few players, the game ends and goes back to the lobby. Waiting players
   * count if the ejection ends the round, since they join before the next one.
   * @param game The current game.
   * @param playerId Player identifier.
   * @param minPlayers Fewest players the game needs.
   * @returns Whether they were ejected, or why not.
   */
  eject(game: BaseGame, playerId: string, minPlayers?: number): EjectOutcome;

  /**
   * The last player ejected while the game was underway, until the game's
   * lifecycle stage next changes.
   * @param game The current game.
   * @returns Who was ejected and what that ended, or null.
   */
  ejection(game: BaseGame): EjectionNotice | null;

  /**
   * List the waiting players, sorted by name.
   * @returns Waiting players.
   */
  list(): PlayerInfo[];

  /**
   * Forget every waiting player and the last ejection, as when the session resets.
   */
  clear(): void;
}

/**
 * Create the waiting list for a server session.
 * @param options The shared player store, a callback for when the waiting
 *   list or the players change, who is inactive or offline, a callback for
 *   when a player changes their name, and which names nobody may change to
 *   (such as those with medals from someone who left).
 * @returns Waiting players module.
 */
export function createWaitingPlayers(options: {
  playerStore: PlayerStore;
  onChange: () => void;
  presence: Pick<Presence, 'isInactive' | 'isOffline'>;
  onRenamed?: (from: string, to: string) => void;
  isNameReserved?: (name: string) => boolean;
}): WaitingPlayers {
  const { playerStore, onChange, presence, onRenamed, isNameReserved } = options;
  const waiting = new Map<string, string>();
  let lastEjection: (EjectionNotice & { game: BaseGame; stage: LifecycleStage }) | null = null;

  function list(): PlayerInfo[] {
    return Array.from(waiting, ([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }

  /**
   * Whether anyone else, current or waiting, already has this name.
   * @param name Requested name.
   * @param playerId The requester's ID, if they have one.
   * @returns True if the name is taken.
   */
  function isNameTaken(name: string, playerId: string | undefined): boolean {
    const lower = name.toLowerCase();
    return [...playerStore.listPlayers(), ...list()].some(
      (player) => player.id !== playerId && player.name.toLowerCase() === lower
    );
  }

  /**
   * Whether a player may not change to this name: one that is reserved,
   * unless it's only their own name in a different case.
   * @param before The player's current name.
   * @param name Requested name.
   * @returns True if the rename is refused.
   */
  function isRenameRefused(before: string, name: string): boolean {
    return before.toLowerCase() !== name.toLowerCase() && (isNameReserved?.(name) ?? false);
  }

  /**
   * Join a player into the game itself.
   * @param game The current game.
   * @param name Player name.
   * @param playerId The player's ID.
   * @returns Join outcome.
   */
  function joinGame(game: BaseGame, name: string, playerId: string): JoinOutcome {
    const result = game.joinPlayer({ name, playerId });
    if (!result.ok || !result.playerId || !result.name) {
      return { ok: false, error: result.error ?? 'join_failed' };
    }
    return { ok: true, playerId: result.playerId, name: result.name, waiting: false };
  }

  /**
   * Join someone already known, current or waiting, again: perhaps under a
   * new name, which is refused if it's reserved.
   * @param game The current game.
   * @param playerId Their ID.
   * @param isPlayer Whether they're a current player rather than waiting.
   * @param name Requested name.
   * @returns Join outcome.
   */
  function rejoin(game: BaseGame, playerId: string, isPlayer: boolean, name: string): JoinOutcome {
    const before = isPlayer ? playerStore.getPlayerName(playerId) : waiting.get(playerId) ?? name;
    if (isRenameRefused(before, name)) return { ok: false, error: 'name_taken' };
    if (isPlayer) {
      const outcome = joinGame(game, name, playerId);
      if (outcome.ok && before !== outcome.name) onRenamed?.(before, outcome.name);
      return outcome;
    }
    if (before !== name) onRenamed?.(before, name);
    waiting.set(playerId, name);
    onChange();
    return { ok: true, playerId, name, waiting: true };
  }

  function join(game: BaseGame, request: JoinRequest, maxPlayers = Infinity): JoinOutcome {
    const { name, playerId: deviceId } = request;
    const isPlayer = deviceId !== undefined && playerStore.hasPlayer(deviceId);
    const isWaiting = deviceId !== undefined && waiting.has(deviceId);
    const knownId = isPlayer || isWaiting ? deviceId : undefined;

    if (isNameTaken(name, knownId)) return { ok: false, error: 'name_taken' };
    if (knownId !== undefined) return rejoin(game, knownId, isPlayer, name);

    if (playerStore.getPlayerIds().length + waiting.size >= maxPlayers) {
      return { ok: false, error: 'game_full' };
    }
    const playerId = createPlayerId();
    if (game.getLifecycleStage() !== 'playing') return joinGame(game, name, playerId);

    waiting.set(playerId, name);
    onChange();
    return { ok: true, playerId, name, waiting: true };
  }

  function admit(game: BaseGame): void {
    if (waiting.size === 0 || game.getLifecycleStage() === 'playing') return;
    const admitted = list();
    waiting.clear();
    for (const { id, name } of admitted) {
      game.joinPlayer({ name, playerId: id });
    }
  }

  /**
   * Whether a current player may be ejected at this stage of the game.
   * @param stage The game's lifecycle stage.
   * @param playerId Player identifier.
   * @returns True if the Game Master may eject them now.
   */
  function mayEject(stage: LifecycleStage, playerId: string): boolean {
    if (stage === 'playing') return presence.isInactive(playerId);
    if (stage === 'between-rounds') return presence.isOffline(playerId);
    return true;
  }

  /**
   * Take an ejected player out of a game that is underway, ending the game if
   * too few players are left to carry on. When even the waiting players
   * wouldn't make up the numbers the game just ends, without first being
   * asked to carry on.
   * @param game The current game.
   * @param playerId The ejected player, already out of the player store.
   * @param minPlayers Fewest players the game needs.
   * @returns What the ejection ended, if anything.
   */
  function removeFromGame(game: BaseGame, playerId: string, minPlayers?: number): EjectionNotice['ended'] {
    const left = playerStore.getPlayerIds().length;
    if (hasEnoughPlayers(left + waiting.size, minPlayers)) {
      const roundEnded = game.removePlayer(playerId);
      if (hasEnoughPlayers(left, minPlayers) || game.getLifecycleStage() !== 'playing') {
        return roundEnded ? 'round' : null;
      }
    }
    game.endGame?.();
    return 'game';
  }

  function eject(game: BaseGame, playerId: string, minPlayers?: number): EjectOutcome {
    if (waiting.delete(playerId)) {
      onChange();
      return { ok: true };
    }
    if (!playerStore.hasPlayer(playerId)) return { ok: false, error: 'player_not_found' };
    const stage = game.getLifecycleStage();
    if (!mayEject(stage, playerId)) return { ok: false, error: 'not_ejectable_now' };

    const name = playerStore.getPlayerName(playerId);
    playerStore.removePlayer(playerId);
    if (stage === 'playing' || stage === 'between-rounds') {
      const ended = removeFromGame(game, playerId, minPlayers);
      lastEjection = { name, ended, game, stage: game.getLifecycleStage() };
    } else {
      game.removePlayer(playerId);
      lastEjection = null;
    }
    onChange();
    return { ok: true };
  }

  function ejection(game: BaseGame): EjectionNotice | null {
    if (lastEjection?.game !== game || lastEjection.stage !== game.getLifecycleStage()) lastEjection = null;
    return lastEjection && { name: lastEjection.name, ended: lastEjection.ended };
  }

  function clear(): void {
    waiting.clear();
    lastEjection = null;
  }

  return { join, admit, eject, ejection, list, clear };
}
