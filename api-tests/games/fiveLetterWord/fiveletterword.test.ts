import { describe, it, expect } from 'vitest';
import type { FiveLetterWordState } from '@lancade/shared';
import {
  asGame, fixtureDir, gameMaster, getState, joinAll, joinGame, moveClock, openEvents, refusal, startRound, startServer,
  submitWord, type TestServer,
} from '../../harness/index.js';
import { guessWords, playOut } from './helpers.js';

/** The only answer word, so every round's secret word. */
const SECRET = 'APPLE';

/** The words a guess may be: the secret word and the cases' guesses. */
const VALID_WORDS = [SECRET, 'ALPHA', 'AMPLE', 'BERRY', 'CRANE', 'DELTA', 'EARTH', 'FLAME', 'GRAPE', 'MAPLE'];

/** Six guesses that never solve the round. */
const SIX_MISSES = ['BERRY', 'CRANE', 'DELTA', 'EARTH', 'FLAME', 'GRAPE'];

/** A lobby of 5 Letter Word. */
interface Lobby {
  server: TestServer;
  /** The players' IDs, in the order they joined. */
  ids: string[];
}

/**
 * Start a server whose secret word is always {@link SECRET}, choose 5 Letter Word and join players.
 * @param names The players' names.
 * @returns The server and the players' IDs.
 */
async function openLobby(names: string[]): Promise<Lobby> {
  const WORDS_DATA_DIR = fixtureDir({
    'words-5.json': JSON.stringify(VALID_WORDS),
    'answer-words-5.json': JSON.stringify([SECRET]),
  });
  const server = await startServer({ WORDS_DATA_DIR });
  return { server, ids: await joinGame(server, 'fiveletterword', names) };
}

describe('fiveletterword', () => {
  it('refuses to start without players, then starts one round for every player, its word hidden', async () => {
    const { server } = await openLobby([]);
    expect(await gameMaster(server, 'start', { durationMs: 60_000 }))
      .toMatchObject({ status: 409, body: { error: 'not_enough_players' } });
    const [ada, bo] = await joinAll(server, ['Ada', 'Bo']);
    const lobby = await getState(server);
    expect(lobby.lifecycleStage).toBe('lobby');
    expect(asGame(lobby, 'fiveletterword').match).toMatchObject({ id: 0, state: 'idle' });

    expect((await startRound(server)).status).toBe(200);

    const state = await getState(server);
    expect(state.lifecycleStage).toBe('playing');
    expect(asGame(state, 'fiveletterword').match).toEqual({
      id: 1, state: 'active', rowBests: [], targetWord: null, winnerId: null, winnerName: null, graceEndsAt: null,
      finishOrder: [], playerStates: [
        { playerId: ada, playerName: 'Ada', grid: [], solved: false },
        { playerId: bo, playerName: 'Bo', grid: [], solved: false },
      ],
    });
  });

  it("scores each guess on its player's own grid, shows the best of each row, and refuses words that do not fit", async () => {
    const { server, ids: [ada, bo] } = await openLobby(['Ada', 'Bo']);
    await startRound(server);

    expect(await submitWord(server, ada, 'APP')).toMatchObject(refusal('invalid_length'));
    expect(await submitWord(server, ada, 'ZZZZZ')).toMatchObject(refusal('invalid_word'));
    const berry = ['absent', 'present', 'absent', 'absent', 'absent'];
    expect(await submitWord(server, ada, 'BERRY')).toEqual({
      status: 200, body: { ok: true, accepted: true, result: { letters: berry, correctCount: 0, presentCount: 1 } },
    });
    expect((await submitWord(server, bo, 'grape')).status).toBe(200);

    const grape = ['absent', 'absent', 'present', 'present', 'correct'];
    expect(asGame(await getState(server), 'fiveletterword').match).toMatchObject({
      state: 'active',
      playerStates: [{ grid: [{ word: 'BERRY', letters: berry }] }, { grid: [{ word: 'GRAPE', letters: grape }] }],
      rowBests: [{ letters: grape, greenCount: 1, yellowCount: 2 }],
    });
  });

  it('makes the first to solve the winner, then lets the others guess on, word shown, until the grace period ends', async () => {
    const { server, ids: [ada, bo, cy] } = await openLobby(['Ada', 'Bo', 'Cy']);
    expect((await gameMaster(server, 'settings', { settings: { gracePeriodSeconds: 15 } })).status).toBe(200);
    await startRound(server);
    await submitWord(server, bo, 'BERRY');

    expect((await submitWord(server, ada, SECRET)).body).toMatchObject({ result: { correctCount: 5 } });
    const grace = await getState(server);
    expect(grace.lifecycleStage).toBe('playing');
    expect(asGame(grace, 'fiveletterword').match).toMatchObject({
      state: 'grace', winnerId: ada, winnerName: 'Ada', targetWord: SECRET,
      graceEndsAt: (grace as FiveLetterWordState).serverTime + 15_000,
    });
    expect((await submitWord(server, ada, SECRET)).body).toMatchObject({ reason: 'already_solved' });
    await guessWords(server, bo, [SECRET]);
    await moveClock(server, 14_999);
    expect(asGame(await getState(server), 'fiveletterword').match.state).toBe('grace');

    await moveClock(server, 1);
    const ended = await getState(server);
    expect(ended.lifecycleStage).toBe('complete');
    expect(asGame(ended, 'fiveletterword').match).toMatchObject({
      state: 'finished', winnerId: ada, graceEndsAt: null, finishOrder: [
        { playerId: ada, playerName: 'Ada', solved: true, solvedAtRow: 1 },
        { playerId: bo, playerName: 'Bo', solved: true, solvedAtRow: 2 },
        { playerId: cy, playerName: 'Cy', solved: false, solvedAtRow: null },
      ],
    });
  });

  it('ends at once, with no grace period, when the last player still guessing solves it', async () => {
    const { server, ids: [ada] } = await openLobby(['Ada']);
    await startRound(server);

    await guessWords(server, ada, ['BERRY', SECRET]);

    const state = await getState(server);
    expect(state.lifecycleStage).toBe('complete');
    expect(asGame(state, 'fiveletterword').match).toMatchObject({
      state: 'finished', winnerId: ada, graceEndsAt: null, finishOrder: [{ playerId: ada, solved: true, solvedAtRow: 2 }],
    });
  });

  it('ends with no winner, word shown, once every player has used their six guesses', async () => {
    const { server, ids: [ada, bo] } = await openLobby(['Ada', 'Bo']);
    await startRound(server);
    const events = await openEvents(server);

    await guessWords(server, ada, SIX_MISSES);
    expect(await submitWord(server, ada, 'ALPHA')).toMatchObject({ status: 400, body: { reason: 'out_of_guesses' } });
    expect(asGame(await getState(server), 'fiveletterword').match).toMatchObject({ state: 'active', targetWord: null });

    const ended = await playOut(server, events, [bo], SIX_MISSES);
    expect(ended).toMatchObject({
      winnerId: null, targetWord: SECRET, finishOrder: [{ playerId: ada, solved: false }, { playerId: bo, solved: false }],
    });
    expect(ended.playerStates.map((player) => player.grid.length)).toEqual([6, 6]);
  });

  it('lets the Game Master end a round under way or in its grace period, showing the word', async () => {
    const { server, ids: [ada, bo] } = await openLobby(['Ada', 'Bo']);
    expect(await gameMaster(server, 'end')).toMatchObject(refusal('not_active'));
    await startRound(server);
    await submitWord(server, ada, 'BERRY');

    expect(await gameMaster(server, 'end')).toEqual({ status: 200, body: { ok: true } });
    const ended = await getState(server);
    expect(ended.lifecycleStage).toBe('complete');
    expect(asGame(ended, 'fiveletterword').match).toMatchObject({
      id: 1, state: 'finished', targetWord: SECRET, winnerId: null,
      finishOrder: [{ playerId: ada, solved: false }, { playerId: bo, solved: false }],
    });
    expect(await gameMaster(server, 'end')).toMatchObject({ status: 400, body: { reason: 'not_active' } });
    expect((await submitWord(server, bo, 'CRANE')).body).toMatchObject({ reason: 'round_not_active' });

    await startRound(server);
    await submitWord(server, ada, SECRET);
    expect(asGame(await getState(server), 'fiveletterword').match).toMatchObject({ id: 2, state: 'grace' });
    expect((await gameMaster(server, 'end')).status).toBe(200);
    expect(asGame(await getState(server), 'fiveletterword').match).toMatchObject({
      state: 'finished', graceEndsAt: null, finishOrder: [{ playerId: ada, solved: true }, { playerId: bo, solved: false }],
    });
  });

  it('keeps green letters in place in hard mode, which the Game Master turns on or off only between rounds', async () => {
    const { server, ids: [ada] } = await openLobby(['Ada']);
    const gameSettings = async () => ((await getState(server)) as FiveLetterWordState).gameSettings;
    expect(await gameSettings()).toEqual({ hardMode: 0, gracePeriodSeconds: 60 });
    expect(await gameMaster(server, 'settings', { settings: { hardMode: 1 } })).toEqual({ status: 200, body: { ok: true } });
    expect(await gameSettings()).toMatchObject({ hardMode: 1 });
    await startRound(server);
    expect(await gameMaster(server, 'settings', { settings: { hardMode: 0 } }))
      .toMatchObject(refusal('game_active'));

    // ALPHA's A is in place.
    await submitWord(server, ada, 'ALPHA');
    expect(await submitWord(server, ada, 'MAPLE')).toMatchObject({ status: 400, body: { reason: 'hard_mode_wrong_position' } });
    expect((await submitWord(server, ada, 'AMPLE')).status).toBe(200);

    await gameMaster(server, 'end');
    expect((await gameMaster(server, 'settings', { settings: { hardMode: 0 } })).status).toBe(200);
    expect(await gameSettings()).toMatchObject({ hardMode: 0 });
    await startRound(server);
    await submitWord(server, ada, 'ALPHA');
    expect((await submitWord(server, ada, 'MAPLE')).status).toBe(200);
  });

  // Node doesn't refuse a start mid-round: it answers 200 and counts down, and then
  // the game refuses the start, with nothing broadcast to clear the countdown.
  it('answers a start mid-round, yet the round carries on unchanged once its countdown ends', async () => {
    const { server, ids: [ada] } = await openLobby(['Ada', 'Bo']);
    await startRound(server);
    await submitWord(server, ada, 'BERRY');

    expect((await startRound(server)).status).toBe(200);

    const state = await getState(server);
    expect(state.pendingStart).toBeNull();
    expect(asGame(state, 'fiveletterword').match).toMatchObject({ id: 1, state: 'active', playerStates: [{ grid: [{ word: 'BERRY' }] }, { grid: [] }] });
  });
});
