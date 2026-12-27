import { describe, it, expect } from 'vitest';
import {
  CLIENT_GRACE_MS, INACTIVE_AFTER_MS, asGame, gameMaster, getState, moveClock, post, refusal, startServer, submitWord,
  waitForGame,
} from '../../harness/index.js';
import { eject } from '../../plugins/waiting-players-helpers.js';
import { beginRound, ROUND_MS } from '../categoryclashshared/cases.js';
import {
  finishAll, finishRound, giveWords, openLobby, playToVote, voteOut, type PlayerWord,
} from '../categoryclashshared/helpers.js';

/**
 * A letter other than the round's.
 * @param letter The round's letter.
 * @returns Another letter.
 */
function otherLetter(letter: string): string {
  return letter === 'A' ? 'B' : 'A';
}

describe('quickfire', () => {
  it('refuses a word outside a round, one not starting with the letter, and one already given, naming who gave it or the word', async () => {
    const server = await startServer();
    const { ids: [ada, bo], events } = await openLobby(server, 'quickfire', ['Ada', 'Bo']);

    expect(await submitWord(server, ada, 'Alpha')).toEqual(refusal('round_not_active'));
    const { letter } = await beginRound(server, events);
    const word = `${letter}lpha`;

    expect(await submitWord(server, ada, word)).toEqual({ status: 200, body: { ok: true, accepted: true } });
    expect(await submitWord(server, ada, word.toUpperCase()))
      .toEqual(refusal('already_used_by_self', { blockedWord: word.toLowerCase() }));
    expect(await submitWord(server, bo, word.toLowerCase())).toEqual(refusal('duplicate', { blockedByName: 'Ada' }));
    expect(await submitWord(server, ada, `${letter}afé`)).toEqual({ status: 200, body: { ok: true, accepted: true } });
    expect(await submitWord(server, bo, `${letter}AFÉ`)).toEqual(refusal('duplicate', { blockedByName: 'Ada' }));
    expect(await submitWord(server, bo, `${otherLetter(letter!)}og`)).toEqual(refusal('invalid_letter'));
  });

  it('goes from the lobby through play and the vote to its results, once every player finishes and every word giver votes, sharing a tied win', async () => {
    const server = await startServer();
    const { ids: [ada, bo], events } = await openLobby(server, 'quickfire', ['Ada', 'Bo']);
    expect(await getState(server)).toMatchObject({ lifecycleStage: 'lobby', round: { state: 'idle' } });

    const round = await beginRound(server, events);
    expect(round.participants).toEqual([ada, bo]);
    expect((await getState(server)).lifecycleStage).toBe('playing');
    expect(await finishRound(server, ada, round.id + 1)).toEqual(refusal('wrong_round'));
    const words: PlayerWord[] = [[ada, `${round.letter}lpha`], [bo, `${round.letter}eta`]];
    expect((await playToVote(server, events, round, [ada, bo], words)).state).toBe('voting');
    expect((await getState(server)).lifecycleStage).toBe('playing');

    for (const voter of [ada, bo]) expect(await voteOut(server, voter)).toEqual({ status: 200, body: { ok: true } });
    const results = (await waitForGame(events, 'quickfire', ({ round }) => round.state === 'results')).round;
    expect([results.winnerIds, results.winnerNames]).toEqual([[ada, bo], ['Ada', 'Bo']]);
    expect((await getState(server)).lifecycleStage).toBe('complete');
  });

  it('votes out a word half the voters vote out, never counting a vote on one\'s own word, and the highest final score wins', async () => {
    const server = await startServer();
    const { ids: [ada, bo], events } = await openLobby(server, 'quickfire', ['Ada', 'Bo']);
    const round = await beginRound(server, events);
    const [alpha, beta, gamma] = ['lpha', 'eta', 'amma'].map((rest) => `${round.letter}${rest}`);
    const other = `${otherLetter(round.letter!)}og`;
    const words: PlayerWord[] = [[ada, alpha], [ada, beta], [bo, alpha.toLowerCase()], [bo, other], [bo, gamma]];
    for (const [playerId, word] of words) await submitWord(server, playerId, word);
    const { anonymousWords } = await playToVote(server, events, round, [ada, bo]);
    const idOf = (word: string) => anonymousWords!.find((entry) => entry.word === word)!.id;

    expect((await voteOut(server, ada, [idOf(alpha), idOf(gamma)])).status).toBe(200);
    expect((await voteOut(server, bo, [idOf(beta)])).status).toBe(200);
    const results = (await waitForGame(events, 'quickfire', ({ round }) => round.state === 'results')).round;

    const { category } = round;
    const word = (text: string, status: string, downvotedByNames: string[] = [], blockedByName: string | null = null) => (
      { word: text, category, status, blockedByName, downvotedByNames }
    );
    expect(results.resultsByPlayer).toEqual({
      [ada]: {
        name: 'Ada', totalSubmitted: 2, rejected: 0, votedOut: 1, finalScore: 1,
        words: [word(alpha, 'accepted'), word(beta, 'voted_out', ['Bo'])],
      },
      [bo]: {
        name: 'Bo', totalSubmitted: 3, rejected: 2, votedOut: 1, finalScore: 0,
        words: [word(alpha.toLowerCase(), 'rejected', [], 'Ada'), word(other, 'rejected'), word(gamma, 'voted_out', ['Ada'])],
      },
    });
    expect([results.winnerIds, results.winnerNames]).toEqual([[ada], ['Ada']]);
  });

  it('lists the words without who gave them, in the order given, only during the vote, with IDs the votes count against', async () => {
    const server = await startServer();
    const { ids: [ada, bo], events } = await openLobby(server, 'quickfire', ['Ada', 'Bo']);
    const round = await beginRound(server, events);
    const [boWord, adaWord] = [`${round.letter}eta`, `${round.letter}lpha`];
    expect(round).not.toHaveProperty('anonymousWords');

    const voting = await playToVote(server, events, round, [ada, bo], [[bo, boWord], [ada, adaWord]]);
    const entry = (word: string) => ({ id: expect.any(String), word, category: round.category });
    expect(voting.anonymousWords).toEqual([entry(boWord), entry(adaWord)]);
    await voteOut(server, ada, [voting.anonymousWords![0].id]);
    await voteOut(server, bo);

    const results = (await waitForGame(events, 'quickfire', ({ round }) => round.state === 'results')).round;
    expect(results).not.toHaveProperty('anonymousWords');
    expect(results.resultsByPlayer![bo].words).toMatchObject([{ word: boWord, status: 'voted_out' }]);
  });

  it('lets only players who gave a word vote, and takes a ballot that is not a list as voting nothing out', async () => {
    const server = await startServer();
    const { ids: [ada, bo, cy], events } = await openLobby(server, 'quickfire', ['Ada', 'Bo', 'Cy']);
    const round = await beginRound(server, events);
    const words: PlayerWord[] = [[ada, `${round.letter}lpha`], [bo, `${round.letter}eta`]];
    const voting = await playToVote(server, events, round, [ada, bo, cy], words);
    const ids = voting.anonymousWords!.map((entry) => entry.id);
    const ballot = (playerId: string, downvotedWordIds: unknown) => (
      post(server, '/api/round/votes', { key: server.playerKey, playerId, downvotedWordIds })
    );

    expect(await voteOut(server, cy)).toEqual(refusal('not_participant'));
    expect(await ballot(ada, { votes: ids })).toEqual({ status: 200, body: { ok: true } });
    expect(await ballot(bo, null)).toEqual({ status: 200, body: { ok: true } });

    const results = (await waitForGame(events, 'quickfire', ({ round }) => round.state === 'results')).round;
    expect(Object.keys(results.resultsByPlayer!)).toEqual([ada, bo]);
    expect([results.resultsByPlayer![ada].finalScore, results.resultsByPlayer![bo].finalScore]).toEqual([1, 1]);
  });

  it('goes straight to empty results with no winner when nobody gives a word, once the round clock runs out or everyone finishes', async () => {
    const server = await startServer();
    const { ids, events } = await openLobby(server, 'quickfire', ['Ada', 'Bo']);
    const noResults = { state: 'results', resultsByPlayer: {}, winnerIds: [], winnerNames: [] };

    await beginRound(server, events);
    await moveClock(server, ROUND_MS + CLIENT_GRACE_MS);
    expect((await waitForGame(events, 'quickfire', ({ round }) => round.state === 'results')).round).toMatchObject(noResults);

    const { id } = await beginRound(server, events);
    await finishAll(server, ids, id);
    expect((await waitForGame(events, 'quickfire', ({ round }) => round.state === 'results')).round).toMatchObject(noResults);
  });

  it('ends a round in play, for good, or in the vote, back to the lobby, and refuses to end one not started', async () => {
    const server = await startServer();
    const { ids: [ada, bo], events } = await openLobby(server, 'quickfire', ['Ada', 'Bo']);
    const ended = async () => {
      expect(await gameMaster(server, 'end')).toEqual({ status: 200, body: { ok: true } });
      await waitForGame(events, 'quickfire', ({ round }) => round.id === 0 && round.state === 'idle');
      expect((await getState(server)).lifecycleStage).toBe('lobby');
    };

    expect(await gameMaster(server, 'end')).toEqual(refusal('not_active'));
    await beginRound(server, events);
    await ended();
    await moveClock(server, ROUND_MS + CLIENT_GRACE_MS);
    expect(asGame(await getState(server), 'quickfire').round).toMatchObject({ id: 0, state: 'idle' });

    const round = await beginRound(server, events);
    await giveWords(server, [[ada, `${round.letter}lpha`], [bo, `${round.letter}eta`]]);
    await moveClock(server, ROUND_MS + CLIENT_GRACE_MS);
    await waitForGame(events, 'quickfire', ({ round }) => round.state === 'voting');
    await ended();
  });

  it('adds a custom category before a round, choosing it', async () => {
    const server = await startServer();
    expect((await gameMaster(server, 'game', { gameId: 'quickfire' })).status).toBe(200);

    expect(await gameMaster(server, 'category', { addCustom: 'My Custom' })).toEqual({
      status: 200, body: { ok: true, category: 'My Custom' },
    });
    const { settings } = asGame(await getState(server), 'quickfire');
    expect(settings.categories).toContain('My Custom');
    expect(settings.selectedCategory).toBe('My Custom');
  });

  it('waits on nobody while the round clock runs, then on each word giver yet to vote, and carries on without one ejected, leaving them out of the results and the medals', async () => {
    const server = await startServer();
    const { ids: [ada, bo, cy], events } = await openLobby(server, 'quickfire', ['Ada', 'Bo', 'Cy']);
    const round = await beginRound(server, events);
    await moveClock(server, INACTIVE_AFTER_MS);
    expect((await getState(server)).inactivePlayerIds).toEqual([]);

    const words: PlayerWord[] = [[ada, `${round.letter}lpha`], [bo, `${round.letter}eta`], [cy, `${round.letter}amma`]];
    await playToVote(server, events, round, [ada, bo, cy], words);
    await voteOut(server, ada);
    await moveClock(server, INACTIVE_AFTER_MS);
    expect((await getState(server)).inactivePlayerIds).toEqual([bo, cy].sort());

    await voteOut(server, bo);
    expect(await eject(server, cy)).toEqual({ status: 200, body: { ok: true } });
    const results = (await waitForGame(events, 'quickfire', ({ round }) => round.state === 'results')).round;
    expect(Object.keys(results.resultsByPlayer!)).toEqual([ada, bo]);
    expect(Object.keys((await getState(server)).olympics!).sort()).toEqual(['Ada', 'Bo']);
  });
});
