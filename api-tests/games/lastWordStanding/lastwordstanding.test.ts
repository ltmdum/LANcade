import { describe, it, expect } from 'vitest';
import type { LastWordStandingMatchState, LastWordStandingState } from '@lancade/shared';
import {
  gameMaster, getState, join, joinAll, moveClock, openEvents, startRound, startServer, submitWord, vote, type EventStream,
  type TestServer,
} from '../../harness/index.js';
import { INACTIVE_AFTER_MS, eject } from '../../plugins/waiting-players-helpers.js';
import { matchIn, playTurn, voteOut, waitForMatch } from './helpers.js';

/** How long each turn and each vote lasts: the duration the Game Master starts the match with. */
const TURN_MS = 5_000;

/** A match under way. */
interface Match {
  server: TestServer;
  /** The players' IDs, in the order they joined. */
  ids: string[];
  /** A player page watching the match, waited past the state the match began with. */
  events: EventStream;
  /** The match as it began. */
  match: LastWordStandingMatchState;
}

/**
 * Choose Last Word Standing as Game Master, then join players to it.
 * @param server The server.
 * @param names The players' names, in the order they join.
 * @returns Their IDs, in the same order.
 */
async function joinGame(server: TestServer, names: string[]): Promise<string[]> {
  expect((await gameMaster(server, 'game', { gameId: 'lastwordstanding' })).status).toBe(200);
  return joinAll(server, names);
}

/**
 * Start a match as Game Master, move the clock through its countdown, and wait for
 * its first turn, whose player and letter are random picks, on the event stream.
 * @param server The server, whose players have joined.
 * @param events A page's event stream.
 * @param turnMs How long each turn and vote lasts.
 * @returns The match as it began.
 */
async function startMatch(server: TestServer, events: EventStream, turnMs = TURN_MS): Promise<LastWordStandingMatchState> {
  expect((await startRound(server, turnMs)).status).toBe(200);
  await events.waitForState((state) => state.pendingStart !== null);
  return waitForMatch(events, (match) => match.state === 'active');
}

/**
 * Players join a fresh server, the Game Master starts a match, and a player page watches it.
 * @param names The players' names.
 * @param turnMs How long each turn and vote lasts.
 * @returns The match.
 */
async function startWith(names: string[], turnMs = TURN_MS): Promise<Match> {
  const server = await startServer();
  const ids = await joinGame(server, names);
  const events = await openEvents(server);
  return { server, ids, events, match: await startMatch(server, events, turnMs) };
}

describe('last word standing', () => {
  it('starts with two or more players in a shuffled order, on a random letter in the chosen category, and refuses moves out of turn', async () => {
    const server = await startServer();
    const [ada] = await joinGame(server, ['Ada']);
    expect(await gameMaster(server, 'start', { durationMs: TURN_MS })).toEqual({ status: 409, body: { error: 'not_enough_players' } });
    const [bo, cy] = await joinAll(server, ['Bo', 'Cy']);
    for (const durationMs of [-10, 0]) {
      expect(await gameMaster(server, 'start', { durationMs })).toEqual({ status: 400, body: { error: 'invalid_duration' } });
    }
    expect(await gameMaster(server, 'category', { addCustom: 'My Custom' })).toEqual({ status: 200, body: { ok: true, category: 'My Custom' } });
    const lobby = await getState(server) as LastWordStandingState;
    expect(lobby).toMatchObject({ lifecycleStage: 'lobby', settings: { selectedCategory: 'My Custom' }, match: { state: 'idle' } });
    expect(lobby.settings.categories).toContain('My Custom');
    const events = await openEvents(server);

    const match = await startMatch(server, events);
    const [first, second] = match.order;
    expect([...match.order].sort()).toEqual([ada, bo, cy].sort());
    expect(match).toMatchObject({
      id: 1, category: 'My Custom', currentPlayerId: first, activePlayerIds: match.order, eliminatedPlayerIds: [],
      scores: { [ada]: 0, [bo]: 0, [cy]: 0 }, turnEndsAt: match.turnStartedAt! + TURN_MS,
    });
    expect(match.currentLetter).toMatch(/^[A-Z]$/);
    const late = await join(server, 'Late');
    expect(late.waiting).toBe(true);

    expect(await submitWord(server, second, 'READY')).toEqual({ status: 400, body: { ok: false, reason: 'not_turn' } });
    expect(await vote(server, second, 'accept')).toEqual({ status: 400, body: { ok: false, reason: 'not_voting' } });
    const otherLetter = match.currentLetter === 'A' ? 'B' : 'A';
    expect(await submitWord(server, first, `${otherLetter}pple`)).toEqual({ status: 400, body: { ok: false, reason: 'invalid_letter' } });
    const word = `${match.currentLetter}pple`;
    expect(await submitWord(server, first, word)).toEqual({ status: 200, body: { ok: true, accepted: true } });
    expect(await waitForMatch(events, (next) => next.state === 'voting')).toMatchObject({
      pendingWord: { word, playerId: first },
      votes: { submittedIds: [], totalEligible: 2, voteEndsAt: match.turnStartedAt! + TURN_MS },
    });
    expect(await vote(server, first, 'accept')).toEqual({ status: 400, body: { ok: false, reason: 'not_eligible' } });
    expect(await vote(server, late.playerId, 'accept')).toEqual({ status: 403, body: { error: 'not_a_player' } });
    const voting = await getState(server);
    expect(voting).toMatchObject({ lifecycleStage: 'playing', waitingPlayers: [{ id: late.playerId, name: 'Late' }] });
    expect(matchIn(voting).order).not.toContain(late.playerId);
  });

  it('scores a word most voters accept and moves on; half the votes against give a last chance in half the time, and a second rejection puts the player out, though they still vote', async () => {
    const { server, events, match } = await startWith(['Ada', 'Bo', 'Cy']);
    const [first, second, third] = match.order;

    const accepted = await playTurn(server, events, match, 'accept');
    expect(accepted).toMatchObject({
      state: 'active', currentPlayerId: second, scores: { [first]: 1, [second]: 0, [third]: 0 },
      usedWords: [{ word: accepted.lastOutcome!.word, playerId: first }], lastOutcome: { playerId: first, outcome: 'accepted' },
    });
    const word = `${accepted.currentLetter}ord`;
    expect((await submitWord(server, second, word)).status).toBe(200);
    expect((await vote(server, first, 'accept')).status).toBe(200);
    expect((await vote(server, third, 'reject')).status).toBe(200);
    const lastChance = await waitForMatch(events, (next) => next.lastOutcome?.word === word);
    expect(lastChance).toMatchObject({
      state: 'active', currentPlayerId: second, lastChance: true, turnEndsAt: lastChance.turnStartedAt! + TURN_MS / 2,
      usedWords: [{ playerId: first }], lastOutcome: { playerId: second, outcome: 'rejected', lastChance: false },
    });
    const out = await playTurn(server, events, lastChance, 'reject');
    expect(out).toMatchObject({
      currentPlayerId: third, activePlayerIds: [first, third], eliminatedPlayerIds: [second],
      lastOutcome: { playerId: second, outcome: 'rejected', lastChance: true },
    });

    expect(await playTurn(server, events, out, 'accept')).toMatchObject({
      currentPlayerId: first, scores: { [first]: 1, [second]: 0, [third]: 1 },
    });
  });

  it('settles a vote when its time runs out on the votes cast: with none the word stands, and a tie rejects it', async () => {
    const { server, events, match } = await startWith(['Ada', 'Bo', 'Cy']);
    const [first, second, third] = match.order;

    const unvoted = `${match.currentLetter}ord`;
    expect((await submitWord(server, first, unvoted)).status).toBe(200);
    await moveClock(server, TURN_MS);
    const accepted = await waitForMatch(events, (next) => next.lastOutcome?.word === unvoted);
    expect(accepted).toMatchObject({ state: 'active', currentPlayerId: second, usedWords: [{ word: unvoted, playerId: first }] });

    const tied = `${accepted.currentLetter}ord2`;
    expect((await submitWord(server, second, tied)).status).toBe(200);
    expect((await vote(server, third, 'reject')).status).toBe(200);
    await moveClock(server, TURN_MS);
    expect(await waitForMatch(events, (next) => next.lastOutcome?.word === tied)).toMatchObject({
      state: 'active', currentPlayerId: second, lastChance: true, usedWords: [{ word: unvoted }], lastOutcome: { outcome: 'rejected' },
    });
  });

  it('refuses a word already played in the match, in any case, once its letter comes round again', async () => {
    const { server, events, match: start } = await startWith(['Ada', 'Bo']);
    let match = start;
    const playedOn = (letter: string | null) => match.usedWords.find(({ word }) => word[0] === letter);

    // Each turn's letter is a random pick, so play until one comes round again: by the 27th turn at the latest.
    while (!playedOn(match.currentLetter)) match = await playTurn(server, events, match, 'accept');

    const { word } = playedOn(match.currentLetter)!;
    expect(await submitWord(server, match.currentPlayerId!, word.toLowerCase())).toEqual({ status: 400, body: { ok: false, reason: 'duplicate' } });
  });

  it('ends a match on a turn or a vote, back to the lobby without its turn timer, and refuses to end one not started', async () => {
    const server = await startServer();
    await joinGame(server, ['Ada', 'Bo']);
    const events = await openEvents(server);
    const ended = { lifecycleStage: 'lobby', match: { id: 0, state: 'idle', order: [] } };

    expect(await gameMaster(server, 'end')).toEqual({ status: 400, body: { ok: false, reason: 'not_active' } });
    await startMatch(server, events);
    expect(await gameMaster(server, 'end')).toEqual({ status: 200, body: { ok: true } });
    expect(await getState(server)).toMatchObject(ended);

    // The ended match's turn would have run out a second into this one.
    const match = await startMatch(server, events);
    await moveClock(server, TURN_MS - 1);
    expect(matchIn(await getState(server))).toMatchObject({ state: 'active', currentPlayerId: match.order[0], eliminatedPlayerIds: [] });
    expect((await submitWord(server, match.order[0], `${match.currentLetter}ord`)).status).toBe(200);
    expect(await gameMaster(server, 'end')).toEqual({ status: 200, body: { ok: true } });
    expect(await getState(server)).toMatchObject(ended);
  });

  it('plays on with a last player tied with one out until a word of theirs is accepted, and ends at once when the last is ahead', async () => {
    const { server, ids, events, match } = await startWith(['Ada', 'Bo']);
    const [first, second] = match.order;

    await moveClock(server, TURN_MS);
    const tied = await waitForMatch(events, (next) => next.lastOutcome?.outcome === 'timeout');
    expect(tied).toMatchObject({
      state: 'active', currentPlayerId: second, activePlayerIds: [second], winnerId: null, lastRevival: null,
      lastOutcome: { playerId: first, word: null, lastChance: false },
    });
    expect(await playTurn(server, events, tied, 'accept')).toMatchObject({
      state: 'finished', winnerId: second, winnerIds: [second], winnerNames: [['Ada', 'Bo'][ids.indexOf(second)]],
      scores: { [first]: 0, [second]: 1 },
    });

    const [leader, trailer] = (await playTurn(server, events, await startMatch(server, events), 'accept')).order;
    await moveClock(server, TURN_MS);
    expect(await waitForMatch(events, (next) => next.state === 'finished')).toMatchObject({
      activePlayerIds: [leader], winnerIds: [leader], scores: { [leader]: 1, [trailer]: 0 },
    });
    expect((await getState(server)).lifecycleStage).toBe('complete');
  });

  it('brings back every player tied on the score when the last one left is voted out, and plays on once each says READY', async () => {
    const { server, ids, events, match } = await startWith(['Ada', 'Bo', 'Cy']);
    const [first, second, third] = match.order;

    let next = await playTurn(server, events, match, 'accept');
    next = await voteOut(server, events, next);
    next = await playTurn(server, events, next, 'accept');
    // The first player is out on 1, level with the third.
    const tied = await voteOut(server, events, next);
    expect(tied).toMatchObject({
      state: 'active', currentPlayerId: third, activePlayerIds: [third], eliminatedPlayerIds: [second, first], winnerId: null,
    });
    const revival = await voteOut(server, events, tied);
    expect(revival).toMatchObject({
      state: 'revival-ready', activePlayerIds: [first, third], eliminatedPlayerIds: [second], currentPlayerId: null,
      currentLetter: null, winnerId: null, revivalReadyPlayerIds: [],
      lastRevival: { id: expect.any(Number), wordNumber: 2, revivedPlayerIds: [first, third] },
    });
    expect((await getState(server)).lifecycleStage).toBe('playing');

    expect(await submitWord(server, second, 'READY')).toEqual({ status: 400, body: { ok: false, reason: 'not_revived' } });
    expect(await submitWord(server, first, 'APPLE')).toEqual({ status: 400, body: { ok: false, reason: 'invalid_command' } });
    expect(await submitWord(server, first, 'ready')).toEqual({ status: 200, body: { ok: true, accepted: true } });
    expect(await waitForMatch(events, (next) => next.revivalReadyPlayerIds.length === 1)).toMatchObject({
      state: 'revival-ready', revivalReadyPlayerIds: [first],
    });
    expect(await submitWord(server, first, 'READY')).toEqual({ status: 400, body: { ok: false, reason: 'already_ready' } });
    expect((await submitWord(server, third, 'READY')).status).toBe(200);
    const resumed = await waitForMatch(events, (next) => next.state === 'active');
    expect(resumed).toMatchObject({ currentPlayerId: first, currentLetter: expect.stringMatching(/^[A-Z]$/), revivalReadyPlayerIds: [first, third] });

    expect(await voteOut(server, events, await playTurn(server, events, resumed, 'accept'))).toMatchObject({
      state: 'finished', winnerIds: [first], winnerNames: [['Ada', 'Bo', 'Cy'][ids.indexOf(first)]], scores: { [first]: 2, [second]: 0, [third]: 1 },
    });
  });

  it('waits on no one during a turn, which runs out, but on each player brought back until they are ready, and plays on without one ejected', async () => {
    const longTurnMs = INACTIVE_AFTER_MS + TURN_MS;
    const { server, events, match } = await startWith(['Ada', 'Bo', 'Cy'], longTurnMs);
    const [first, second, third] = match.order;

    await moveClock(server, INACTIVE_AFTER_MS);
    expect((await getState(server)).inactivePlayerIds).toEqual([]);
    await moveClock(server, TURN_MS + 2 * longTurnMs);
    expect(await waitForMatch(events, (next) => next.state === 'revival-ready')).toMatchObject({
      activePlayerIds: [first, second, third], eliminatedPlayerIds: [], lastOutcome: { playerId: third, outcome: 'timeout' },
      lastRevival: { wordNumber: 1, revivedPlayerIds: [first, second, third] },
    });

    await moveClock(server, INACTIVE_AFTER_MS);
    expect((await getState(server)).inactivePlayerIds).toEqual([first, second, third].sort());
    for (const id of [first, second]) expect((await submitWord(server, id, 'READY')).status).toBe(200);
    expect((await getState(server)).inactivePlayerIds).toEqual([third]);
    expect(await eject(server, third)).toEqual({ status: 200, body: { ok: true } });
    const resumed = await waitForMatch(events, (next) => next.state === 'active');
    expect(resumed).toMatchObject({ order: [first, second], activePlayerIds: [first, second], currentPlayerId: first });
    expect(resumed.scores).toEqual({ [first]: 0, [second]: 0 });
    expect((await getState(server)).inactivePlayerIds).toEqual([]);
  });
});
