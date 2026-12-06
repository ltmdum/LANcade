import { describe, it, expect, vi } from 'vitest';
import type { MindMatchState, TelepathyState, UndercoverAgentState } from '@lancade/shared';
import { createWaitingPlayers, hasEnoughPlayers } from '../waiting-players.js';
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
  const inactive = new Set<string>();
  const offline = new Set<string>();
  const presence = { isInactive: (id: string) => inactive.has(id), isOffline: (id: string) => offline.has(id) };
  const onRenamed = vi.fn();
  const medalNames = new Set<string>();
  const isNameReserved = (name: string) => medalNames.has(name.toLowerCase());
  const waiting = createWaitingPlayers({ playerStore, onChange, presence, onRenamed, isNameReserved });
  const ids = names.map((name) => joinedId(waiting.join(game, { name })));
  return { game, playerStore, waiting, onChange, onRenamed, medalNames, ids, inactive, offline };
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

    it('says when a current player changes their name', () => {
      const { game, waiting, ids, onRenamed } = setup('telepathy', ['Alice', 'Bob']);

      waiting.join(game, { name: 'Ali', playerId: ids[0] });

      expect(onRenamed).toHaveBeenCalledWith('Alice', 'Ali');
    });

    it('says when a waiting player changes their name', () => {
      const { game, waiting, onRenamed } = setup('telepathy', ['Alice', 'Bob']);
      game.startRound(0);
      const carol = joinedId(waiting.join(game, { name: 'Carol' }));

      waiting.join(game, { name: 'Caz', playerId: carol });

      expect(onRenamed).toHaveBeenCalledWith('Carol', 'Caz');
    });

    it('refuses a rename to the name of someone who left with medals', () => {
      const { game, waiting, ids, medalNames, onRenamed } = setup('telepathy', ['Alice', 'Bob']);
      medalNames.add('priya');

      expect(waiting.join(game, { name: 'Priya', playerId: ids[0] })).toEqual({ ok: false, error: 'name_taken' });
      expect(onRenamed).not.toHaveBeenCalled();
    });

    it('refuses a waiting player a rename to the name of someone who left with medals', () => {
      const { game, waiting, medalNames } = setup('telepathy', ['Alice', 'Bob']);
      game.startRound(0);
      const carol = joinedId(waiting.join(game, { name: 'Carol' }));
      medalNames.add('priya');

      expect(waiting.join(game, { name: 'PRIYA', playerId: carol })).toEqual({ ok: false, error: 'name_taken' });
    });

    it('lets someone who left with medals come back under their name', () => {
      const { game, waiting, medalNames } = setup('telepathy', ['Alice', 'Bob']);
      medalNames.add('priya');

      expect(waiting.join(game, { name: 'Priya' })).toMatchObject({ ok: true, name: 'Priya' });
    });

    it('lets a player with medals change the case of their own name', () => {
      const { game, waiting, ids, medalNames, onRenamed } = setup('telepathy', ['Alice', 'Bob']);
      medalNames.add('alice');

      expect(waiting.join(game, { name: 'ALICE', playerId: ids[0] })).toMatchObject({ ok: true, name: 'ALICE' });
      expect(onRenamed).toHaveBeenCalledWith('Alice', 'ALICE');
    });

    it('says nothing when a player rejoins under the same name, or a new player joins', () => {
      const { game, waiting, ids, onRenamed } = setup('telepathy', ['Alice', 'Bob']);

      waiting.join(game, { name: 'Alice', playerId: ids[0] });
      waiting.join(game, { name: 'Carol' });

      expect(onRenamed).not.toHaveBeenCalled();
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

  describe('ejecting', () => {
    it('ejects a waiting player', () => {
      const { game, waiting, onChange } = setup('telepathy', ['Alice', 'Bob']);
      game.startRound(0);
      const carol = joinedId(waiting.join(game, { name: 'Carol' }));
      onChange.mockClear();

      expect(waiting.eject(game, carol)).toEqual({ ok: true });
      expect(waiting.list()).toEqual([]);
      expect(onChange).toHaveBeenCalled();
    });

    it('ejects a current player', () => {
      const { game, waiting, playerStore, ids } = setup('telepathy', ['Alice', 'Bob']);

      expect(waiting.eject(game, ids[0])).toEqual({ ok: true });
      expect(playerStore.hasPlayer(ids[0])).toBe(false);
    });

    it('tells the game once the player has left the player store', () => {
      const { game, waiting, playerStore, ids } = setup('telepathy', ['Alice', 'Bob']);
      const stillStored: boolean[] = [];
      const removePlayer = vi.spyOn(game, 'removePlayer').mockImplementation((id) => {
        stillStored.push(playerStore.hasPlayer(id));
        return false;
      });

      waiting.eject(game, ids[0]);

      expect(removePlayer).toHaveBeenCalledWith(ids[0]);
      expect(stillStored).toEqual([false]);
    });

    it('does not tell the game about a waiting player', () => {
      const { game, waiting } = setup('telepathy', ['Alice', 'Bob']);
      game.startRound(0);
      const carol = joinedId(waiting.join(game, { name: 'Carol' }));
      const removePlayer = vi.spyOn(game, 'removePlayer');

      waiting.eject(game, carol);

      expect(removePlayer).not.toHaveBeenCalled();
    });

    it('reports an unknown player', () => {
      const { game, waiting, onChange } = setup('telepathy', []);

      expect(waiting.eject(game, 'nobody')).toEqual({ ok: false, error: 'player_not_found' });
      expect(onChange).not.toHaveBeenCalled();
    });
  });

  describe('who the Game Master may eject', () => {
    it('refuses to eject a player mid-round unless they are holding the game up', async () => {
      await withFakeTimers(() => {
        const { game, waiting, playerStore, ids } = setup('mindmatch', ['Alice', 'Bob', 'Carol', 'Dave']);
        game.startRound(30000);

        expect(waiting.eject(game, ids[3])).toEqual({ ok: false, error: 'not_ejectable_now' });
        expect(playerStore.hasPlayer(ids[3])).toBe(true);
      });
    });

    it('ejects an inactive player mid-round', async () => {
      await withFakeTimers(() => {
        const { game, waiting, playerStore, ids, inactive } = setup('mindmatch', ['Alice', 'Bob', 'Carol', 'Dave']);
        game.startRound(30000);
        inactive.add(ids[3]);

        expect(waiting.eject(game, ids[3])).toEqual({ ok: true });
        expect(playerStore.hasPlayer(ids[3])).toBe(false);
      });
    });

    it('ejects a waiting player mid-round', () => {
      const { game, waiting } = setup('telepathy', ['Alice', 'Bob']);
      game.startRound(0);
      const carol = joinedId(waiting.join(game, { name: 'Carol' }));

      expect(waiting.eject(game, carol)).toEqual({ ok: true });
    });

    it('refuses to eject a player between rounds unless they are offline', () => {
      const { game, waiting, ids, offline } = setup('telepathy', ['Alice', 'Bob', 'Carol']);
      game.startRound(0);
      finishTelepathyLevel(game, ids);
      expect(game.getLifecycleStage()).toBe('between-rounds');

      expect(waiting.eject(game, ids[2])).toEqual({ ok: false, error: 'not_ejectable_now' });
      offline.add(ids[2]);
      expect(waiting.eject(game, ids[2])).toEqual({ ok: true });
    });

    it('ejects anyone once the game is complete', async () => {
      await withFakeTimers(() => {
        const { game, waiting, ids } = setup('mindmatch', ['Alice', 'Bob', 'Carol']);
        game.updateSettings?.({ winningScore: 5 });
        while (game.getLifecycleStage() !== 'complete') {
          game.startRound(30000);
          ids.forEach((id, i) => game.submitWord(id, i < 2 ? 'match' : 'other'));
        }

        expect(waiting.eject(game, ids[2])).toEqual({ ok: true });
      });
    });
  });

  describe('ejection notice', () => {
    it('tells everyone who was ejected mid-round, until the stage changes', async () => {
      await withFakeTimers(() => {
        const { game, waiting, ids, inactive } = setup('mindmatch', ['Alice', 'Bob', 'Carol', 'Dave']);
        game.startRound(30000);
        game.submitWord(ids[0], 'apple');
        inactive.add(ids[3]);

        waiting.eject(game, ids[3]);
        expect(waiting.ejection(game)).toEqual({ name: 'Dave', ended: null });

        game.submitWord(ids[1], 'apple');
        game.submitWord(ids[2], 'zebra');
        expect(game.getLifecycleStage()).toBe('between-rounds');
        expect(waiting.ejection(game)).toBeNull();
      });
    });

    it('does not say the round ended when the game carried on and the round simply finished', async () => {
      await withFakeTimers(() => {
        const { game, waiting, ids, inactive } = setup('mindmatch', ['Alice', 'Bob', 'Carol', 'Dave']);
        game.startRound(30000);
        game.submitWord(ids[0], 'apple');
        game.submitWord(ids[1], 'apple');
        game.submitWord(ids[2], 'zebra');
        inactive.add(ids[3]);

        waiting.eject(game, ids[3]);

        expect(game.getLifecycleStage()).toBe('between-rounds');
        expect(waiting.ejection(game)).toEqual({ name: 'Dave', ended: null });
      });
    });

    it('says when the ejection ended the round, and keeps saying so until the next round', async () => {
      await withFakeTimers(() => {
        const { game, waiting, ids, inactive } = setup('undercoveragent', ['Alice', 'Bob', 'Carol', 'Dave']);
        game.startRound(30000);
        inactive.add(ids[3]);

        waiting.eject(game, ids[3]);
        expect(waiting.ejection(game)).toEqual({ name: 'Dave', ended: 'round' });
        expect(waiting.ejection(game)).toEqual({ name: 'Dave', ended: 'round' });

        game.startRound(30000);
        expect(waiting.ejection(game)).toBeNull();
      });
    });

    it('gives no notice for ejections in the lobby or of waiting players', () => {
      const { game, waiting, ids } = setup('telepathy', ['Alice', 'Bob', 'Carol']);
      waiting.eject(game, ids[2]);
      expect(waiting.ejection(game)).toBeNull();

      game.startRound(0);
      const dave = joinedId(waiting.join(game, { name: 'Dave' }));
      waiting.eject(game, dave);
      expect(waiting.ejection(game)).toBeNull();
    });
  });

  describe('too few players left', () => {
    it('ends the game when an ejection mid-round leaves too few players', () => {
      const { game, waiting, ids, inactive } = setup('tradingexchange', ['Alice', 'Bob']);
      game.startRound(30000);
      const removePlayer = vi.spyOn(game, 'removePlayer');
      inactive.add(ids[1]);

      expect(waiting.eject(game, ids[1], 2)).toEqual({ ok: true });

      expect(game.getLifecycleStage()).toBe('lobby');
      expect(waiting.ejection(game)).toEqual({ name: 'Bob', ended: 'game' });
      expect(removePlayer).not.toHaveBeenCalled();
    });

    it('ends the game when an ejection between rounds leaves too few players', () => {
      const { game, waiting, ids, offline } = setup('telepathy', ['Alice', 'Bob']);
      game.startRound(0);
      finishTelepathyLevel(game, ids);
      offline.add(ids[1]);

      waiting.eject(game, ids[1], 2);

      expect(game.getLifecycleStage()).toBe('lobby');
      expect(waiting.ejection(game)).toEqual({ name: 'Bob', ended: 'game' });
    });

    it('carries on with enough players', async () => {
      await withFakeTimers(() => {
        const { game, waiting, ids, inactive } = setup('mindmatch', ['Alice', 'Bob', 'Carol', 'Dave']);
        game.startRound(30000);
        inactive.add(ids[3]);

        waiting.eject(game, ids[3], 3);

        expect(game.getLifecycleStage()).toBe('playing');
        expect(waiting.ejection(game)).toEqual({ name: 'Dave', ended: null });
      });
    });

    it('carries on if the ejection ends the round and a waiting player makes up the numbers', async () => {
      await withFakeTimers(() => {
        const { game, waiting, ids, inactive } = setup('undercoveragent', ['Alice', 'Bob', 'Carol']);
        game.startRound(30000);
        waiting.join(game, { name: 'Dave' });
        inactive.add(ids[2]);

        waiting.eject(game, ids[2], 3);
        waiting.admit(game);

        expect(game.getLifecycleStage()).toBe('between-rounds');
        expect(waiting.ejection(game)).toEqual({ name: 'Carol', ended: 'round' });
        expect(game.startRound(30000).ok).toBe(true);
      });
    });

    it('does not let a waiting player rescue a round that is still being played', async () => {
      await withFakeTimers(() => {
        const { game, waiting, ids, inactive } = setup('tradingexchange', ['Alice', 'Bob']);
        game.startRound(30000);
        waiting.join(game, { name: 'Carol' });
        inactive.add(ids[1]);

        waiting.eject(game, ids[1], 2);

        expect(game.getLifecycleStage()).toBe('lobby');
        expect(waiting.ejection(game)).toEqual({ name: 'Bob', ended: 'game' });
        game.dispose?.();
      });
    });

    it('leaves the lobby alone', () => {
      const { game, waiting, ids } = setup('telepathy', ['Alice', 'Bob']);
      waiting.eject(game, ids[1], 2);
      expect(waiting.ejection(game)).toBeNull();
    });

    it('drops the notice once another game is opened', () => {
      const { game, waiting, ids, inactive } = setup('tradingexchange', ['Alice', 'Bob']);
      game.startRound(30000);
      inactive.add(ids[1]);
      waiting.eject(game, ids[1], 2);

      expect(waiting.ejection(setup('telepathy', []).game)).toBeNull();
    });
  });

  it.each([
    ['telepathy', 2], ['tradingexchange', 2], ['lastwordstanding', 2], ['alphabetrace', 2],
    ['mindmatch', 3], ['undercoveragent', 3], ['doublebluff', 3],
  ])('needs enough players for %s', (gameId, minPlayers) => {
    gameRegistry.setEnabledGames([gameId]);
    expect(gameRegistry.getGame(gameId)!.minPlayers).toBe(minPlayers);
  });

  it('knows when there are enough players, needing at least one', () => {
    expect(hasEnoughPlayers(2, 3)).toBe(false);
    expect(hasEnoughPlayers(3, 3)).toBe(true);
    expect(hasEnoughPlayers(0)).toBe(false);
    expect(hasEnoughPlayers(1)).toBe(true);
  });

  describe.each(gameRegistry.getAllRegisteredIds())('ejecting from %s', (gameId) => {
    it('leaves no trace of the player in the lobby', async () => {
      await withFakeTimers(() => {
        const { game, waiting, ids } = setup(gameId, ['Alice', 'Bob', 'Carol', 'Dave']);

        waiting.eject(game, ids[3]);

        expect(JSON.stringify(game.getState())).not.toContain(ids[3]);
      });
    });

    it('starts the next round without them', async () => {
      await withFakeTimers(() => {
        const { game, waiting, ids } = setup(gameId, ['Alice', 'Bob', 'Carol', 'Dave']);

        waiting.eject(game, ids[3]);
        game.startRound(60_000);

        expect(game.getLifecycleStage()).toBe('playing');
        expect(JSON.stringify(game.getState())).not.toContain(ids[3]);
      });
    });

    // 5 Letter Word never waits on anyone, so nobody is ejected from it mid-game.
    it.skipIf(gameId === 'fiveletterword')('goes back to the lobby, with no trace of them, when too few players are left', async () => {
      await withFakeTimers(() => {
        gameRegistry.setEnabledGames([gameId]);
        const minPlayers = gameRegistry.getGame(gameId)!.minPlayers ?? 1;
        const { game, waiting, ids, inactive } = setup(gameId, ['Alice', 'Bob', 'Carol'].slice(0, minPlayers));
        game.startRound(60_000);
        inactive.add(ids[0]);

        waiting.eject(game, ids[0], minPlayers);

        expect(game.getLifecycleStage()).toBe('lobby');
        expect(game.getOlympicsResult?.() ?? null).toBeNull();
        expect(JSON.stringify(game.getState())).not.toContain(ids[0]);
      });
    });
  });

  describe('clearing', () => {
    it('forgets waiting players and the last ejection', () => {
      const { game, waiting, ids, inactive } = setup('telepathy', ['Alice', 'Bob', 'Carol']);
      game.startRound(0);
      waiting.join(game, { name: 'Dave' });
      inactive.add(ids[0]);
      waiting.eject(game, ids[0], 2);

      waiting.clear();

      expect(waiting.list()).toEqual([]);
      expect(waiting.ejection(game)).toBeNull();
    });
  });
});
