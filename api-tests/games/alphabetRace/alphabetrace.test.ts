import { describe, it, expect } from 'vitest';
import type { AlphabetRaceMatchState } from '@lancade/shared';
import {
  asGame, gameMaster, getState, join, joinAll, moveClock, openEvents, post, startGame, startRound, startServer, submitWord,
  vote, waitForGame, type EventStream, type TestServer,
} from '../../harness/index.js';
import { takeLetter } from './helpers.js';

/** How long each vote lasts: the duration the Game Master starts the race with. */
const VOTE_MS = 5_000;

/** A race under way. */
interface Race {
  /** The players' IDs, in the order they joined. */
  ids: string[];
  /** A player page watching the race, waited past the state the race began with. */
  events: EventStream;
  /** The race as it began. */
  race: AlphabetRaceMatchState;
}

/**
 * Players join, the Game Master starts a race, and a player page watches it.
 * @param server The server.
 * @param names The players' names.
 * @returns The race.
 */
async function startRace(server: TestServer, names: string[]): Promise<Race> {
  const ids = await joinAll(server, names);
  await startGame(server, 'alphabetrace', VOTE_MS);
  const events = await openEvents(server);
  return { ids, events, race: (await waitForGame(events, 'alphabetrace', ({ match }) => match.state === 'racing')).match };
}

/**
 * Wait for the next vote to begin.
 * @param events A page's event stream.
 * @returns The race, voting.
 */
async function voteBegins(events: EventStream): Promise<AlphabetRaceMatchState> {
  return (await waitForGame(events, 'alphabetrace', ({ match }) => match.state === 'voting')).match;
}

describe('alphabetrace', () => {
  it('refuses to start without two players, or with a vote time that is not above zero', async () => {
    const server = await startServer();
    await join(server, 'Ada');
    await gameMaster(server, 'game', { gameId: 'alphabetrace' });

    expect(await gameMaster(server, 'start', { durationMs: VOTE_MS }))
      .toMatchObject({ status: 409, body: { error: 'not_enough_players' } });
    await join(server, 'Bo');
    // JSON sends NaN and Infinity as null.
    for (const durationMs of [-1, 0, null]) {
      expect(await gameMaster(server, 'start', { durationMs }))
        .toMatchObject({ status: 400, body: { error: 'invalid_duration' } });
    }
  });

  it('lets players join in the lobby, then starts a race over all 26 letters in the chosen category', async () => {
    const server = await startServer();
    await gameMaster(server, 'game', { gameId: 'alphabetrace' });
    const ada = await join(server, 'Ada');
    const bo = await join(server, 'Bo');
    expect(ada).toMatchObject({ name: 'Ada', waiting: false });
    expect((await gameMaster(server, 'category', { category: 'Brands' })).body).toEqual({ ok: true, category: 'Brands' });
    const lobby = await getState(server);
    expect(lobby).toMatchObject({ lifecycleStage: 'lobby', players: [{ id: ada.playerId, name: 'Ada' }, { name: 'Bo' }] });
    expect(asGame(lobby, 'alphabetrace').match.state).toBe('idle');

    expect((await startRound(server, VOTE_MS)).status).toBe(200);

    const state = await getState(server);
    const race = asGame(state, 'alphabetrace').match;
    expect(state.lifecycleStage).toBe('playing');
    expect(race).toMatchObject({
      id: 1, state: 'racing', category: 'Brands', participants: [ada.playerId, bo.playerId],
      scores: { [ada.playerId]: 0, [bo.playerId]: 0 }, currentLetterIndex: 0, currentLetter: race.letterSequence[0],
    });
    expect([...race.letterSequence].sort().join('')).toBe('ABCDEFGHIJKLMNOPQRSTUVWXYZ');
  });

  it('puts the first word that starts with the letter to a vote, refusing words that do not fit', async () => {
    const server = await startServer();
    const { ids: [ada, bo], events, race } = await startRace(server, ['Ada', 'Bo']);
    const letter = race.currentLetter!;

    expect((await submitWord(server, ada, `${letter === 'A' ? 'B' : 'A'}oop`)).body).toMatchObject({ reason: 'invalid_letter' });
    for (const word of ['', '   ']) {
      expect(await submitWord(server, ada, word)).toMatchObject({ status: 400, body: { error: 'word_empty' } });
    }
    expect(await submitWord(server, ada, `${letter}pple`)).toEqual({ status: 200, body: { ok: true, accepted: true } });

    expect(await voteBegins(events)).toMatchObject({ submittedWord: `${letter}pple`, submittedBy: ada });
    expect((await submitWord(server, bo, `${letter}ob`)).body).toMatchObject({ reason: 'not_racing' });
    expect((await getState(server)).lifecycleStage).toBe('playing');
  });

  it('scores the word and moves on to the next letter once the voters accept it', async () => {
    const server = await startServer();
    const { ids: [ada, bo, cy], events, race } = await startRace(server, ['Ada', 'Bo', 'Cy']);
    await submitWord(server, ada, `${race.currentLetter}pple`);

    expect((await vote(server, bo, 'accept')).status).toBe(200);
    expect((await waitForGame(events, 'alphabetrace', ({ match }) => match.votesAccept === 1)).match).toMatchObject({
      submittedByName: 'Ada', votesAccept: 1, votesReject: 0, votedPlayerIds: [bo], eligibleVoterCount: 2,
    });
    // The decision may also come as a plain string.
    expect((await post(server, '/api/round/votes', { key: server.playerKey, playerId: cy, votes: 'accept' })).status).toBe(200);

    expect((await waitForGame(events, 'alphabetrace', ({ match }) => match.completedCount === 1)).match)
      .toMatchObject({ state: 'racing', scores: { [ada]: 1 }, currentLetterIndex: 1 });
  });

  it('refuses a vote from the submitter, a second vote, and anything but accept or reject', async () => {
    const server = await startServer();
    const { ids: [ada, bo], race } = await startRace(server, ['Ada', 'Bo', 'Cy']);
    await submitWord(server, ada, `${race.currentLetter}pple`);

    expect((await vote(server, ada, 'accept')).body).toMatchObject({ reason: 'not_eligible' });
    const maybe = { key: server.playerKey, playerId: bo, decision: 'maybe' };
    expect((await post(server, '/api/round/votes', maybe)).body).toMatchObject({ reason: 'invalid_vote' });
    expect((await vote(server, bo, 'accept')).status).toBe(200);
    expect((await vote(server, bo, 'accept')).body).toMatchObject({ reason: 'already_voted' });
  });

  it('penalises a rejected submitter for the rest of the letter, while the others race on and vote', async () => {
    const server = await startServer();
    const { ids: [ada, bo, cy], events, race } = await startRace(server, ['Ada', 'Bo', 'Cy']);
    const letter = race.currentLetter!;
    await submitWord(server, ada, `${letter}pple`);
    expect((await vote(server, bo, 'reject')).status).toBe(200);
    await vote(server, cy, 'reject');

    expect((await waitForGame(events, 'alphabetrace', ({ match }) => match.ineligiblePlayerIds.length > 0)).match).toMatchObject({
      state: 'racing', ineligiblePlayerIds: [ada], scores: { [ada]: 0 }, completedCount: 0,
    });
    expect((await submitWord(server, ada, `${letter}gain`)).body).toMatchObject({ reason: 'ineligible' });
    expect((await submitWord(server, bo, `${letter}ob`)).status).toBe(200);
    expect((await voteBegins(events)).eligibleVoterCount).toBe(2);
    expect((await vote(server, ada, 'accept')).status).toBe(200);
    await vote(server, cy, 'accept');

    const next = (await waitForGame(events, 'alphabetrace', ({ match }) => match.completedCount === 1)).match;
    expect(next).toMatchObject({ ineligiblePlayerIds: [], scores: { [bo]: 1 } });
    expect((await submitWord(server, ada, `${next.currentLetter}gain`)).status).toBe(200);
  });

  it('lifts every penalty once only one player could still submit', async () => {
    const server = await startServer();
    const { ids: [ada, bo, cy], events, race } = await startRace(server, ['Ada', 'Bo', 'Cy']);
    await submitWord(server, ada, `${race.currentLetter}pple`);
    await vote(server, bo, 'reject');
    await vote(server, cy, 'reject');
    await waitForGame(events, 'alphabetrace', ({ match }) => match.ineligiblePlayerIds.length > 0);

    await submitWord(server, bo, `${race.currentLetter}ob`);
    await voteBegins(events);
    await vote(server, ada, 'reject');
    await vote(server, cy, 'reject');

    expect((await waitForGame(events, 'alphabetrace', ({ match }) => match.state === 'racing')).match)
      .toMatchObject({ ineligiblePlayerIds: [], completedCount: 0 });
  });

  it('settles a vote when its time runs out: accepted with no votes, rejected once half the votes reject', async () => {
    const server = await startServer();
    const { ids: [ada, bo, cy], events, race } = await startRace(server, ['Ada', 'Bo', 'Cy']);
    await submitWord(server, ada, `${race.currentLetter}pple`);
    await moveClock(server, VOTE_MS);

    const next = (await waitForGame(events, 'alphabetrace', ({ match }) => match.completedCount === 1)).match;
    expect(next).toMatchObject({ state: 'racing', scores: { [ada]: 1 } });

    await submitWord(server, bo, `${next.currentLetter}ob`);
    await vote(server, cy, 'reject');
    await moveClock(server, VOTE_MS);

    expect((await waitForGame(events, 'alphabetrace', ({ match }) => match.ineligiblePlayerIds.length > 0)).match)
      .toMatchObject({ state: 'racing', ineligiblePlayerIds: [bo], completedCount: 1 });
  });

  it('keeps a late joiner waiting, out of the race, until it ends', async () => {
    const server = await startServer();
    const { ids: [ada, bo], race } = await startRace(server, ['Ada', 'Bo']);
    const late = await join(server, 'Lee');
    expect(late.waiting).toBe(true);
    const asGameMaster = { key: server.gameMasterKey, playerId: late.playerId };

    expect((await submitWord(server, late.playerId, `${race.currentLetter}ee`)).body).toMatchObject({ error: 'not_a_player' });
    // The Game Master's key gets past the route's check, but not the game's own.
    const word = { ...asGameMaster, word: `${race.currentLetter}ee` };
    expect((await post(server, '/api/round/submit', word)).body).toMatchObject({ reason: 'not_participant' });
    await submitWord(server, ada, `${race.currentLetter}pple`);
    expect((await vote(server, late.playerId, 'accept')).body).toMatchObject({ error: 'not_a_player' });
    const ballot = { ...asGameMaster, decision: 'accept' };
    expect((await post(server, '/api/round/votes', ballot)).body).toMatchObject({ reason: 'not_eligible' });
    const during = await getState(server);
    expect(during.waitingPlayers).toEqual([{ id: late.playerId, name: 'Lee' }]);
    expect(asGame(during, 'alphabetrace').match.participants).toEqual([ada, bo]);

    await gameMaster(server, 'end');
    expect((await getState(server)).players.map((player) => player.name)).toContain('Lee');
  });

  it('lets the Game Master end a race early, back to the lobby, where the cut-short vote changes nothing', async () => {
    const server = await startServer();
    await gameMaster(server, 'game', { gameId: 'alphabetrace' });
    expect(await gameMaster(server, 'end')).toMatchObject({ status: 400, body: { reason: 'not_active' } });
    const { ids: [ada], race } = await startRace(server, ['Ada', 'Bo']);
    await submitWord(server, ada, `${race.currentLetter}pple`);

    expect(await gameMaster(server, 'end')).toEqual({ status: 200, body: { ok: true } });
    const ended = await getState(server);
    expect(ended.lifecycleStage).toBe('lobby');
    expect(asGame(ended, 'alphabetrace').match).toMatchObject({ id: 0, state: 'idle' });
    await moveClock(server, VOTE_MS);
    expect(asGame(await getState(server), 'alphabetrace').match).toMatchObject({ id: 0, state: 'idle', scores: {} });

    await startRound(server, VOTE_MS);
    expect(asGame(await getState(server), 'alphabetrace').match).toMatchObject({ id: 1, state: 'racing' });
  });

  it('finishes after the 26th letter, with the highest scorer as the winner', async () => {
    const server = await startServer();
    let { ids: [ada, bo], events, race } = await startRace(server, ['Ada', 'Bo']);

    while (race.state !== 'finished') race = await takeLetter(server, events, race, ada, [bo]);

    expect(race).toMatchObject({ completedCount: 26, winnerIds: [ada], winnerNames: ['Ada'], scores: { [ada]: 26, [bo]: 0 } });
    expect((await getState(server)).lifecycleStage).toBe('complete');
    expect(await gameMaster(server, 'end')).toMatchObject({ status: 400, body: { reason: 'not_active' } });
  });

  it('declares every player on the top score a winner', async () => {
    const server = await startServer();
    let { ids: [ada, bo], events, race } = await startRace(server, ['Ada', 'Bo']);

    while (race.state !== 'finished') {
      const [submitter, voter] = race.completedCount % 2 === 0 ? [ada, bo] : [bo, ada];
      race = await takeLetter(server, events, race, submitter, [voter]);
    }

    expect(race).toMatchObject({ winnerIds: [ada, bo], scores: { [ada]: 13, [bo]: 13 } });
  });

  // Node doesn't refuse a start mid-race: it answers 200 and counts down, and then
  // the game refuses the start, with nothing broadcast to clear the countdown.
  it('answers a start mid-race, yet the race carries on unchanged once its countdown ends', async () => {
    const server = await startServer();
    const { ids: [ada], race } = await startRace(server, ['Ada', 'Bo']);

    expect((await startRound(server, VOTE_MS)).status).toBe(200);
    const racing = await getState(server);
    expect(racing.pendingStart).toBeNull();
    expect(asGame(racing, 'alphabetrace').match).toMatchObject({ id: 1, state: 'racing', letterSequence: race.letterSequence });

    await submitWord(server, ada, `${race.currentLetter}pple`);
    expect((await startRound(server, VOTE_MS)).status).toBe(200);
    expect(asGame(await getState(server), 'alphabetrace').match).toMatchObject({ id: 1, state: 'voting', submittedBy: ada });
  });

  it('chooses, picks at random or adds a category only outside a race', async () => {
    const server = await startServer();
    await join(server, 'Ada');
    await join(server, 'Bo');
    await gameMaster(server, 'game', { gameId: 'alphabetrace' });

    expect((await gameMaster(server, 'category', { random: true })).body).toEqual({ ok: true, category: expect.any(String) });
    expect((await gameMaster(server, 'category', { addCustom: 'Custom Category' })).body)
      .toEqual({ ok: true, category: 'Custom Category' });
    const { settings } = await getState(server);
    expect(settings.categories).toContain('Custom Category');
    expect(settings.selectedCategory).toBe('Custom Category');

    await startRound(server, VOTE_MS);
    for (const choice of [{ category: 'Animals' }, { random: true }, { addCustom: 'Custom' }]) {
      expect(await gameMaster(server, 'category', choice)).toMatchObject({ status: 400, body: { reason: 'round_active' } });
    }
  });
});
