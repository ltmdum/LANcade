import { describe, it, expect } from 'vitest';
import type {
  JoinPlayerResponse, MindMatchState, ServerState, UndercoverAgentState,
} from '@lancade/shared';
import {
  gameMaster, getState, join, joinAll, moveClock, openEvents, post, startGame, startServer, type TestServer,
} from '../harness/index.js';
import { placeCard, telepathyHands } from './telepathy-moves.js';
import {
  HOLD_UPS, INACTIVE_AFTER_MS, eject, joinAs, playLostLevel, playMindMatchToTheEnd, submitWord,
} from './waiting-players-helpers.js';

/** Every game, as the default games config enables them. */
const GAMES = [
  'telepathy', 'quickfire', 'multicat', 'lastwordstanding', 'fiveletterword', 'mindmatch', 'alphabetrace',
  'undercoveragent', 'doublebluff', 'tradingexchange', 'ninedash',
];

/** The fewest players each game needs; any other game needs one. */
const MIN_PLAYERS: Record<string, number> = {
  telepathy: 2, tradingexchange: 2, lastwordstanding: 2, alphabetrace: 2, mindmatch: 3, undercoveragent: 3, doublebluff: 3,
};

/**
 * The names of the players in the session, current players first, then waiting players.
 * @param state The state.
 * @returns Their names.
 */
function names(state: ServerState): { players: string[]; waiting: string[] } {
  return { players: state.players.map((p) => p.name), waiting: state.waitingPlayers.map((p) => p.name) };
}

/**
 * Play Mind Match to its end with Ada, Bo and Priya, then eject Priya, who leaves
 * with her gold medal.
 * @param server The server.
 * @returns Ada's and Bo's IDs.
 */
async function medalsWithPriyaGone(server: TestServer): Promise<{ ada: string; bo: string }> {
  const [ada, bo, priya] = await joinAll(server, ['Ada', 'Bo', 'Priya']);
  await playMindMatchToTheEnd(server, [ada, priya, bo]);
  await eject(server, priya);
  return { ada, bo };
}

/**
 * The names with medals, sorted.
 * @param server The server.
 * @returns The medal tally's names.
 */
async function medalNames(server: TestServer): Promise<string[]> {
  return Object.keys((await getState(server)).olympics ?? {}).sort();
}

describe('waiting players', () => {
  describe('mid-round joins', () => {
    it('puts a mid-round joiner on the waiting list with their own id, dealing them no Telepathy cards', async () => {
      const server = await startServer();
      await joinAll(server, ['Ada', 'Bo']);
      await startGame(server, 'telepathy');
      const hands = await telepathyHands(server);
      const events = await openEvents(server);

      const carol = await join(server, 'Carol');

      expect(carol).toEqual({ playerId: expect.any(String), name: 'Carol', waiting: true });
      const state = await events.waitForState((s) => s.waitingPlayers.length > 0);
      expect(state.waitingPlayers).toEqual([{ id: carol.playerId, name: 'Carol' }]);
      expect(names(state).players).not.toContain('Carol');
      expect(await telepathyHands(server)).toEqual(hands);
    });

    it('does not keep a Mind Match round waiting on a mid-round joiner', async () => {
      const server = await startServer();
      const ids = await joinAll(server, ['Ada', 'Bo', 'Carol']);
      await startGame(server, 'mindmatch');
      await join(server, 'Dave');

      for (const [i, id] of ids.entries()) await submitWord(server, id, `word${i}`);

      expect(((await getState(server)) as MindMatchState).round.state).toBe('claiming');
    });

    it('gives every player in an Undercover Agent round a role', async () => {
      const server = await startServer();
      const ids = await joinAll(server, ['Ada', 'Bo', 'Carol']);
      await startGame(server, 'undercoveragent');

      await join(server, 'Dave');

      expect(((await getState(server)) as UndercoverAgentState).match.participants).toEqual(expect.arrayContaining(ids));
    });
  });

  describe('joining outside a round', () => {
    it('joins a player straight into the game in the lobby', async () => {
      const server = await startServer();

      expect(await join(server, 'Ada')).toMatchObject({ waiting: false });
      expect(names(await getState(server))).toEqual({ players: ['Ada'], waiting: [] });
    });

    it('joins a player straight into the game between rounds', async () => {
      const server = await startServer();
      await joinAll(server, ['Ada', 'Bo']);
      await playLostLevel(server);

      expect(await join(server, 'Carol')).toMatchObject({ waiting: false });
    });

    it('gives a new player a fresh id, ignoring an id the server does not know', async () => {
      const server = await startServer();

      const reply = await joinAs(server, 'Ada', 'stale-id');

      expect((reply.body as JoinPlayerResponse).playerId).not.toBe('stale-id');
    });
  });

  describe('admitting', () => {
    it('keeps players waiting while the round is still being played, then admits them with the id they were given', async () => {
      const server = await startServer();
      await joinAll(server, ['Ada', 'Bo']);
      await startGame(server, 'telepathy');
      const carol = await join(server, 'Carol');

      await placeCard(server, 'lowest');
      expect(names(await getState(server))).toEqual({ players: ['Ada', 'Bo'], waiting: ['Carol'] });

      await placeCard(server, 'loses');
      const state = await getState(server);
      expect(state.players).toContainEqual({ id: carol.playerId, name: 'Carol' });
      expect(state.waitingPlayers).toEqual([]);
    });

    it('admits waiting players when the game is ended', async () => {
      const server = await startServer();
      await joinAll(server, ['Ada', 'Bo']);
      await startGame(server, 'telepathy');
      await join(server, 'Carol');

      await gameMaster(server, 'end');

      expect(names(await getState(server))).toEqual({ players: ['Ada', 'Bo', 'Carol'], waiting: [] });
    });
  });

  describe('names', () => {
    it("refuses a mid-round joiner a waiting player's or a current player's name, whatever its case", async () => {
      const server = await startServer();
      await joinAll(server, ['Ada', 'Bo']);
      await startGame(server, 'telepathy');
      await join(server, 'Carol');

      expect(await joinAs(server, 'carol')).toEqual({ status: 409, body: { error: 'name_taken' } });
      expect(await joinAs(server, 'ADA')).toEqual({ status: 409, body: { error: 'name_taken' } });
    });

    it('lets a waiting player change their name, keeping their id', async () => {
      const server = await startServer();
      await joinAll(server, ['Ada', 'Bo']);
      await startGame(server, 'telepathy');
      const carol = await join(server, 'Carol');

      const reply = await joinAs(server, 'Caz', carol.playerId);

      expect(reply.body).toEqual({ playerId: carol.playerId, name: 'Caz', waiting: true });
      expect((await getState(server)).waitingPlayers).toEqual([{ id: carol.playerId, name: 'Caz' }]);
    });

    it('lets a current player rejoin mid-round without waiting', async () => {
      const server = await startServer();
      const [ada] = await joinAll(server, ['Ada', 'Bo']);
      await startGame(server, 'telepathy');

      const reply = await joinAs(server, 'Ada', ada);

      expect(reply.body).toEqual({ playerId: ada, name: 'Ada', waiting: false });
    });

    it('keeps medals with a player who changes their name, but refuses the name of someone who left with medals', async () => {
      const server = await startServer();
      const { ada, bo } = await medalsWithPriyaGone(server);

      expect(await joinAs(server, 'Priya', ada)).toEqual({ status: 409, body: { error: 'name_taken' } });
      expect((await joinAs(server, 'ADA', ada)).body).toMatchObject({ name: 'ADA' });
      await joinAs(server, 'Bob', bo);

      expect(await medalNames(server)).toEqual(['ADA', 'Bob', 'Priya']);
    });

    it('keeps medals where they are when a player rejoins under the same name, or a new player joins', async () => {
      const server = await startServer();
      const { ada } = await medalsWithPriyaGone(server);
      const { olympics } = await getState(server);

      await joinAs(server, 'Ada', ada);
      await join(server, 'Dee');

      expect((await getState(server)).olympics).toEqual(olympics);
    });

    it('lets someone who left with medals come back under their name, and keeps the medals with them while they wait', async () => {
      const server = await startServer();
      await medalsWithPriyaGone(server);
      await join(server, 'Dee');
      await gameMaster(server, 'start', { durationMs: 60_000 });
      const carol = await join(server, 'Carol');

      expect(await joinAs(server, 'PRIYA', carol.playerId)).toEqual({ status: 409, body: { error: 'name_taken' } });
      const priya = await join(server, 'Priya');
      expect(priya).toMatchObject({ name: 'Priya', waiting: true });
      await joinAs(server, 'Pri', priya.playerId);

      expect(await medalNames(server)).toEqual(['Ada', 'Bo', 'Pri']);
    });
  });

  describe('player limit', () => {
    it("counts waiting players towards Telepathy's limit of 20, but lets current players rejoin", async () => {
      const server = await startServer();
      const [ada] = await joinAll(server, ['Ada', 'Bo']);
      await startGame(server, 'telepathy');
      await joinAll(server, Array.from({ length: 18 }, (_, i) => `Player ${i + 3}`));

      expect(await joinAs(server, 'Player 21')).toEqual({ status: 400, body: { error: 'game_full' } });
      expect((await joinAs(server, 'Ada', ada)).status).toBe(200);
    });
  });

  describe('ejecting', () => {
    it('ejects a waiting player mid-round, telling everyone', async () => {
      const server = await startServer();
      await joinAll(server, ['Ada', 'Bo']);
      await startGame(server, 'telepathy');
      const carol = await join(server, 'Carol');
      const events = await openEvents(server);
      await events.waitForState((state) => state.waitingPlayers.length > 0);

      expect(await eject(server, carol.playerId)).toEqual({ status: 200, body: { ok: true } });

      await events.waitForState((state) => state.waitingPlayers.length === 0);
    });

    it('ejects a current player', async () => {
      const server = await startServer();
      const [ada] = await joinAll(server, ['Ada', 'Bo']);

      expect((await eject(server, ada)).status).toBe(200);

      expect(names(await getState(server)).players).toEqual(['Bo']);
    });

    it('does not end an Undercover Agent round when a waiting player is ejected', async () => {
      const server = await startServer();
      await joinAll(server, ['Ada', 'Bo', 'Carol']);
      await startGame(server, 'undercoveragent');
      const dave = await join(server, 'Dave');

      await eject(server, dave.playerId);

      expect(await getState(server)).toMatchObject({ lifecycleStage: 'playing', ejection: null });
    });

    it('reports an unknown player', async () => {
      const server = await startServer();

      expect(await eject(server, 'nobody')).toEqual({ status: 404, body: { error: 'player_not_found' } });
    });
  });

  describe('who the Game Master may eject', () => {
    it('refuses to eject a player mid-round until they are holding the game up', async () => {
      const server = await startServer();
      const ids = await joinAll(server, ['Ada', 'Bo', 'Carol', 'Dave']);
      await startGame(server, 'mindmatch');

      expect(await eject(server, ids[3])).toEqual({ status: 409, body: { error: 'not_ejectable_now' } });
      expect(names(await getState(server)).players).toContain('Dave');
      await moveClock(server, INACTIVE_AFTER_MS);
      expect((await eject(server, ids[3])).status).toBe(200);
    });

    it('refuses to eject a player between rounds until they are offline', async () => {
      const server = await startServer();
      const ids = await joinAll(server, ['Ada', 'Bo', 'Carol']);
      await playLostLevel(server);

      expect(await eject(server, ids[2])).toEqual({ status: 409, body: { error: 'not_ejectable_now' } });
      await moveClock(server, INACTIVE_AFTER_MS);
      expect((await eject(server, ids[2])).status).toBe(200);
    });

    it('ejects anyone once the game is complete', async () => {
      const server = await startServer();
      const ids = await joinAll(server, ['Ada', 'Bo', 'Carol']);
      await playMindMatchToTheEnd(server, ids);
      expect((await getState(server)).lifecycleStage).toBe('complete');

      expect((await eject(server, ids[2])).status).toBe(200);
    });
  });

  describe('ejection notice', () => {
    it('tells everyone who was ejected mid-round while the game carries on, until the stage changes', async () => {
      const server = await startServer();
      const ids = await joinAll(server, ['Ada', 'Bo', 'Carol', 'Dave']);
      await startGame(server, 'mindmatch');
      await submitWord(server, ids[0], 'apple');
      await moveClock(server, INACTIVE_AFTER_MS);
      const events = await openEvents(server);

      await eject(server, ids[3]);

      const state = await events.waitForState((s) => s.ejection !== null);
      expect(state).toMatchObject({ lifecycleStage: 'playing', ejection: { name: 'Dave', ended: null } });
      await submitWord(server, ids[1], 'apple');
      await submitWord(server, ids[2], 'zebra');
      expect(await getState(server)).toMatchObject({ lifecycleStage: 'between-rounds', ejection: null });
    });

    it('does not say the round ended when the round simply finished without them', async () => {
      const server = await startServer();
      const ids = await joinAll(server, ['Ada', 'Bo', 'Carol', 'Dave']);
      await startGame(server, 'mindmatch');
      for (const [i, word] of ['apple', 'apple', 'zebra'].entries()) await submitWord(server, ids[i], word);
      await moveClock(server, INACTIVE_AFTER_MS);

      await eject(server, ids[3]);

      // The round was waiting only on Dave, so it finishes once he is gone.
      expect(await getState(server)).toMatchObject({
        lifecycleStage: 'between-rounds', ejection: { name: 'Dave', ended: null },
      });
    });

    it('says when the ejection ended the round, and keeps saying so until the next round', async () => {
      const server = await startServer();
      const ids = await joinAll(server, ['Ada', 'Bo', 'Carol', 'Dave']);
      await HOLD_UPS.undercoveragent(server, ids);

      await eject(server, ids[3]);

      const ended = { lifecycleStage: 'between-rounds', ejection: { name: 'Dave', ended: 'round' } };
      expect(await getState(server)).toMatchObject(ended);
      expect(await getState(server)).toMatchObject(ended);
      await gameMaster(server, 'start', { durationMs: 60_000 });
      expect(await getState(server)).toMatchObject({ lifecycleStage: 'playing', ejection: null });
    });

    it('gives no notice for ejections in the lobby or of waiting players', async () => {
      const server = await startServer();
      const ids = await joinAll(server, ['Ada', 'Bo', 'Carol']);

      await eject(server, ids[2]);
      expect(await getState(server)).toMatchObject({ lifecycleStage: 'lobby', ejection: null });

      await startGame(server, 'telepathy');
      const dave = await join(server, 'Dave');
      await eject(server, dave.playerId);
      expect((await getState(server)).ejection).toBeNull();
    });
  });

  describe('too few players left', () => {
    it('ends the game when an ejection mid-round leaves too few players, though a player is waiting', async () => {
      const server = await startServer();
      const ids = await joinAll(server, ['Ada', 'Bo']);
      await startGame(server, 'tradingexchange');
      await join(server, 'Carol');
      await moveClock(server, INACTIVE_AFTER_MS);

      expect((await eject(server, ids[1])).status).toBe(200);

      expect(await getState(server)).toMatchObject({ lifecycleStage: 'lobby', ejection: { name: 'Bo', ended: 'game' } });
    });

    it('carries on if the ejection ends the round and a waiting player makes up the numbers', async () => {
      const server = await startServer();
      const ids = await joinAll(server, ['Ada', 'Bo', 'Carol']);
      await startGame(server, 'undercoveragent');
      await join(server, 'Dave');
      await moveClock(server, INACTIVE_AFTER_MS);

      await eject(server, ids[2]);

      const state = await getState(server);
      expect(state).toMatchObject({ lifecycleStage: 'between-rounds', ejection: { name: 'Carol', ended: 'round' } });
      expect(names(state)).toEqual({ players: ['Ada', 'Bo', 'Dave'], waiting: [] });
      expect((await gameMaster(server, 'start', { durationMs: 60_000 })).status).toBe(200);
      expect((await getState(server)).lifecycleStage).toBe('playing');
    });

    it('drops the notice once another game is opened', async () => {
      const server = await startServer();
      const ids = await joinAll(server, ['Ada', 'Bo']);
      await HOLD_UPS.tradingexchange(server, ids);
      await eject(server, ids[1]);

      await gameMaster(server, 'game', { gameId: 'telepathy' });

      expect((await getState(server)).ejection).toBeNull();
    });
  });

  it.each([...Object.entries(MIN_PLAYERS), ['quickfire', 1] as const])(
    'starts %s with %i or more players, and no fewer',
    async (gameId, minPlayers) => {
      const server = await startServer();
      await joinAll(server, Array.from({ length: minPlayers - 1 }, (_, i) => `Player ${i + 1}`));
      await gameMaster(server, 'game', { gameId });
      expect((await getState(server)).minPlayers).toBe(minPlayers);

      expect(await gameMaster(server, 'start', { durationMs: 60_000 })).toEqual({
        status: 409, body: { error: 'not_enough_players' },
      });
      await join(server, 'Last');
      expect((await gameMaster(server, 'start', { durationMs: 60_000 })).status).toBe(200);
    },
  );

  describe.each(GAMES)('ejecting from %s', (gameId) => {
    it('leaves no trace of a player ejected in the lobby, there or in the next round', async () => {
      const server = await startServer();
      const ids = await joinAll(server, ['Alice', 'Bob', 'Carol', 'Dave']);
      await gameMaster(server, 'game', { gameId });

      await eject(server, ids[3]);
      expect(JSON.stringify(await getState(server))).not.toContain(ids[3]);

      const state = await startGame(server, gameId);
      expect(state.lifecycleStage).toBe('playing');
      expect(JSON.stringify(state)).not.toContain(ids[3]);
    });

    // Alphabet Race and 5 Letter Word never wait on anyone, so nobody is ejected from them mid-game.
    if (!(gameId in HOLD_UPS)) return;
    it('goes back to the lobby, with no trace of them, when too few players are left', async () => {
      const server = await startServer();
      const ids = await joinAll(server, ['Alice', 'Bob', 'Carol'].slice(0, MIN_PLAYERS[gameId] ?? 1));
      await HOLD_UPS[gameId](server, ids);

      expect((await eject(server, ids[0])).status).toBe(200);

      const state = await getState(server);
      expect(state).toMatchObject({ lifecycleStage: 'lobby', ejection: { name: 'Alice', ended: 'game' } });
      expect(state.olympics).toBeUndefined();
      expect(JSON.stringify(state)).not.toContain(ids[0]);
    });
  });

  it('forgets waiting players and the last ejection when the session resets', async () => {
    // Nobody sends a heartbeat after the first, so the session resets 15 s, then 5 s more, after it.
    const server = await startServer({ FIRST_PLAYER_GAME_MASTER: 'true', RESET_WHEN_EMPTY_MS: '5000' });
    await post(server, `/api/heartbeat?key=${server.playerKey}`);
    const ids = await joinAll(server, ['Ada', 'Bo', 'Carol', 'Dave']);
    await startGame(server, 'mindmatch');
    await join(server, 'Eve');
    await moveClock(server, INACTIVE_AFTER_MS);
    await eject(server, ids[3]);
    expect(await getState(server)).toMatchObject({ waitingPlayers: [{ name: 'Eve' }], ejection: { name: 'Dave' } });

    await moveClock(server, 5000);

    expect(await getState(server)).toMatchObject({ waitingPlayers: [], ejection: null });
  });
});
