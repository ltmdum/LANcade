import { describe, it, expect, vi } from 'vitest';
import type { MindMatchState, TelepathyState, UndercoverAgentState } from '@lancade/shared';
import { createWaitingPlayers } from '../waiting-players.js';
import { gameRegistry } from '../games.js';
import type { BaseGame } from '../types.js';
import { createPlayerStore } from '../../shared/stores/player-store.js';
import { createSessionStore } from '../../shared/stores/session-store.js';
import { withFakeTimers } from '../../shared/tests/helpers.js';

/**
 * Create a real game through the registry, with a waiting list, and join
 * the given players in the lobby.
 * @param gameId Registered game id.
 * @param names Names of the players to join.
 * @returns The game, its stores, the waiting list and the player ids.
 */
function setup(gameId: string, names: string[]) {
  gameRegistry.setEnabledGames([gameId]);
  const playerStore = createPlayerStore();
  const onChange = vi.fn();
  const game = gameRegistry.getGame(gameId)!.factory({
    clientGraceMs: 0,
    onStateChange: () => {},
    playerStore,
    sessionStore: createSessionStore(),
  });
  const waiting = createWaitingPlayers({ playerStore, onChange });
  const ids = names.map((name) => joinedId(waiting.join(game, { name })));
  return { game, playerStore, waiting, onChange, ids };
}

/**
 * Unwrap a successful join.
 * @param outcome Join outcome.
 * @returns The player's id.
 */
function joinedId(outcome: ReturnType<ReturnType<typeof createWaitingPlayers>['join']>): string {
  if (!outcome.ok) throw new Error(`join failed: ${outcome.error}`);
  return outcome.playerId;
}

/**
 * End the current Telepathy level by having the players take turns placing
 * cards until it is completed or lost.
 * @param game Telepathy game in a level.
 * @param ids Player ids.
 */
function finishTelepathyLevel(game: BaseGame, ids: string[]): void {
  while (game.getLifecycleStage() === 'playing') {
    for (const id of ids) {
      if (game.getLifecycleStage() !== 'playing') return;
      game.handleAction!(id, { type: 'place' });
    }
  }
}

describe('waiting players', () => {
  describe('mid-round joins', () => {
    it('does not re-deal Telepathy cards when someone joins mid-level', () => {
      const { game, waiting } = setup('telepathy', ['Alice', 'Bob']);
      game.startRound(0);
      const before = (game.getState() as TelepathyState).telepathy;

      const carol = joinedId(waiting.join(game, { name: 'Carol' }));

      const after = (game.getState() as TelepathyState).telepathy;
      expect(after.hands).toEqual(before.hands);
      expect(after.hands![carol]).toBeUndefined();
    });

    it('does not keep a Mind Match round waiting on a mid-round joiner', async () => {
      await withFakeTimers(() => {
        const { game, waiting, ids } = setup('mindmatch', ['Alice', 'Bob', 'Carol']);
        game.startRound(30000);
        waiting.join(game, { name: 'Dave' });

        ids.forEach((id, i) => game.submitWord(id, `word${i}`));

        expect((game.getState() as MindMatchState).round.state).toBe('claiming');
      });
    });

    it('gives every player in an Undercover Agent round a role', async () => {
      await withFakeTimers(() => {
        const { game, waiting } = setup('undercoveragent', ['Alice', 'Bob', 'Carol']);
        game.startRound(30000);
        waiting.join(game, { name: 'Dave' });

        const state = game.getState() as UndercoverAgentState;
        const players = state.players.map((p) => p.id);
        expect(state.match.participants).toEqual(expect.arrayContaining(players));
      });
    });

    it('puts a mid-round joiner on the waiting list with their own id', () => {
      const { game, waiting, playerStore, onChange } = setup('telepathy', ['Alice', 'Bob']);
      game.startRound(0);
      onChange.mockClear();

      const outcome = waiting.join(game, { name: 'Carol' });

      expect(outcome).toEqual({ ok: true, playerId: expect.any(String), name: 'Carol', waiting: true });
      expect(waiting.list()).toEqual([{ id: joinedId(outcome), name: 'Carol' }]);
      expect(playerStore.hasPlayer(joinedId(outcome))).toBe(false);
      expect(onChange).toHaveBeenCalled();
    });
  });

  describe('joining outside a round', () => {
    it('joins a player straight into the game in the lobby', () => {
      const { waiting, playerStore, ids } = setup('telepathy', ['Alice']);

      expect(playerStore.hasPlayer(ids[0])).toBe(true);
      expect(waiting.list()).toEqual([]);
    });

    it('joins a player straight into the game between rounds', () => {
      const { game, waiting, ids } = setup('telepathy', ['Alice', 'Bob']);
      game.startRound(0);
      finishTelepathyLevel(game, ids);
      expect(game.getLifecycleStage()).toBe('between-rounds');

      expect(waiting.join(game, { name: 'Carol' })).toMatchObject({ ok: true, waiting: false });
    });

    it('gives a new player a fresh id, ignoring an id the server does not know', () => {
      const { game, waiting } = setup('telepathy', []);

      const id = joinedId(waiting.join(game, { name: 'Alice', playerId: 'stale-id' }));

      expect(id).not.toBe('stale-id');
    });
  });

  describe('admitting', () => {
    it('admits waiting players with the id they were given once the round ends', () => {
      const { game, waiting, playerStore, ids } = setup('telepathy', ['Alice', 'Bob']);
      game.startRound(0);
      const carol = joinedId(waiting.join(game, { name: 'Carol' }));

      finishTelepathyLevel(game, ids);
      waiting.admit(game);

      expect(playerStore.hasPlayer(carol)).toBe(true);
      expect(playerStore.getPlayerName(carol)).toBe('Carol');
      expect(waiting.list()).toEqual([]);
    });

    it('admits waiting players when the game is ended', () => {
      const { game, waiting, playerStore } = setup('telepathy', ['Alice', 'Bob']);
      game.startRound(0);
      const carol = joinedId(waiting.join(game, { name: 'Carol' }));

      game.endGame!();
      waiting.admit(game);

      expect(playerStore.hasPlayer(carol)).toBe(true);
    });

    it('keeps players waiting while the round is still being played', () => {
      const { game, waiting, playerStore } = setup('telepathy', ['Alice', 'Bob']);
      game.startRound(0);
      const carol = joinedId(waiting.join(game, { name: 'Carol' }));

      waiting.admit(game);

      expect(playerStore.hasPlayer(carol)).toBe(false);
      expect(waiting.list()).toHaveLength(1);
    });
  });

  describe('names', () => {
    it('refuses a name already taken by a waiting player', () => {
      const { game, waiting } = setup('telepathy', ['Alice', 'Bob']);
      game.startRound(0);
      waiting.join(game, { name: 'Carol' });

      expect(waiting.join(game, { name: 'carol' })).toEqual({ ok: false, error: 'name_taken' });
    });

    it('refuses a waiting player the name of a current player', () => {
      const { game, waiting } = setup('telepathy', ['Alice', 'Bob']);
      game.startRound(0);

      expect(waiting.join(game, { name: 'ALICE' })).toEqual({ ok: false, error: 'name_taken' });
    });

    it('lets a waiting player change their name, keeping their id', () => {
      const { game, waiting } = setup('telepathy', ['Alice', 'Bob']);
      game.startRound(0);
      const carol = joinedId(waiting.join(game, { name: 'Carol' }));

      const outcome = waiting.join(game, { name: 'Caz', playerId: carol });

      expect(outcome).toEqual({ ok: true, playerId: carol, name: 'Caz', waiting: true });
      expect(waiting.list()).toEqual([{ id: carol, name: 'Caz' }]);
    });

    it('lets a current player rejoin mid-round without waiting', () => {
      const { game, waiting, ids } = setup('telepathy', ['Alice', 'Bob']);
      game.startRound(0);

      const outcome = waiting.join(game, { name: 'Alice', playerId: ids[0] });

      expect(outcome).toEqual({ ok: true, playerId: ids[0], name: 'Alice', waiting: false });
    });
  });

  describe('player limit', () => {
    it('counts waiting players towards the limit', () => {
      const { game, waiting } = setup('telepathy', ['Alice', 'Bob']);
      game.startRound(0);
      waiting.join(game, { name: 'Carol' }, 3);

      expect(waiting.join(game, { name: 'Dave' }, 3)).toEqual({ ok: false, error: 'game_full' });
    });

    it('refuses new players once the game is full, but lets current players rejoin', () => {
      const { game, waiting, ids } = setup('telepathy', ['Alice', 'Bob']);

      expect(waiting.join(game, { name: 'Carol' }, 2)).toEqual({ ok: false, error: 'game_full' });
      expect(waiting.join(game, { name: 'Alice', playerId: ids[0] }, 2)).toMatchObject({ ok: true });
    });

    it('limits Telepathy to 20 players', () => {
      gameRegistry.setEnabledGames(['telepathy']);
      expect(gameRegistry.getGame('telepathy')!.maxPlayers).toBe(20);
    });
  });

  describe('removing', () => {
    it('removes a waiting player', () => {
      const { game, waiting, onChange } = setup('telepathy', ['Alice', 'Bob']);
      game.startRound(0);
      const carol = joinedId(waiting.join(game, { name: 'Carol' }));
      onChange.mockClear();

      expect(waiting.remove(carol)).toBe(true);
      expect(waiting.list()).toEqual([]);
      expect(onChange).toHaveBeenCalled();
    });

    it('removes a current player', () => {
      const { waiting, playerStore, ids } = setup('telepathy', ['Alice', 'Bob']);

      expect(waiting.remove(ids[0])).toBe(true);
      expect(playerStore.hasPlayer(ids[0])).toBe(false);
    });

    it('reports an unknown player', () => {
      const { waiting, onChange } = setup('telepathy', []);

      expect(waiting.remove('nobody')).toBe(false);
      expect(onChange).not.toHaveBeenCalled();
    });
  });
});
