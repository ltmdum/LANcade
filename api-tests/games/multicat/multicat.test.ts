import { describe, it, expect } from 'vitest';
import {
  CLIENT_GRACE_MS, asGame, gameMaster, getState, moveClock, post, put, refusal, startServer, submitWord, waitForGame,
} from '../../harness/index.js';
import { beginRound, ROUND_MS } from '../categoryclashshared/cases.js';
import { finishRound, giveWords, openLobby, playRound, playToVote, voteOut } from '../categoryclashshared/helpers.js';
import { everyCategory } from './helpers.js';

describe('multicat', () => {
  it('keeps one word per player for each category: a new word frees the one it replaces, and only the last one scores', async () => {
    const server = await startServer();
    const { ids: [ada, bo], events } = await openLobby(server, 'multicat', ['Ada', 'Bo']);
    const round = await beginRound(server, events);
    const [alpha, apple] = [`${round.letter}lpha`, `${round.letter}pple`];
    const [first] = round.categories;

    await giveWords(server, [[ada, alpha, first], [ada, apple, first], [ada, alpha, first]]);
    expect(await submitWord(server, bo, alpha, first)).toEqual(refusal('duplicate', { blockedByName: 'Ada' }));
    await giveWords(server, [[bo, apple, first]]);
    expect(asGame(await getState(server), 'multicat').round.wordsByPlayer).toEqual([
      { playerId: ada, playerName: 'Ada', words: [{ id: expect.any(String), word: alpha, category: first }] },
      { playerId: bo, playerName: 'Bo', words: [{ id: expect.any(String), word: apple, category: first }] },
    ]);

    const { resultsByPlayer } = await playRound(server, events, round, [ada, bo]);
    expect(resultsByPlayer?.[ada]).toMatchObject({ totalSubmitted: 3, finalScore: 1, words: [{ word: alpha, status: 'accepted' }] });
  });

  it('refuses a word for a category not in the round, one another player has, and one the player gave for another category whatever its case', async () => {
    const server = await startServer();
    const { ids: [ada, bo], events } = await openLobby(server, 'multicat', ['Ada', 'Bo']);
    const { letter, categories: [first, second] } = await beginRound(server, events);
    const alpha = `${letter}lpha`;

    expect(await submitWord(server, ada, `${letter}tomic`, 'Unknown')).toEqual(refusal('invalid_category'));
    await giveWords(server, [[ada, alpha, first]]);
    const usedBySelf = refusal('already_used_by_self', { blockedWord: alpha.toLowerCase(), blockedCategory: first });
    expect(await submitWord(server, ada, alpha, second)).toEqual(usedBySelf);
    expect(await submitWord(server, ada, alpha.toLowerCase(), second)).toEqual(usedBySelf);
    expect(await submitWord(server, bo, alpha, second)).toEqual(refusal('duplicate', { blockedByName: 'Ada' }));
    expect(await submitWord(server, bo, `${letter}nother`, second)).toEqual({ status: 200, body: { ok: true, accepted: true } });
  });

  it('waits for every player to finish, then has them vote out words shown in the order given without names, and scores the words kept', async () => {
    const server = await startServer();
    const { ids: [ada, bo], events } = await openLobby(server, 'multicat', ['Ada', 'Bo']);
    const round = await beginRound(server, events);
    const words = everyCategory(round, [ada, bo]);

    await giveWords(server, words);
    expect((await finishRound(server, ada, round.id)).status).toBe(200);
    const playing = asGame(await getState(server), 'multicat').round;
    expect(playing.state).toBe('active');
    expect(playing).not.toHaveProperty('anonymousWords');
    const { anonymousWords } = await playToVote(server, events, round, [bo]);
    expect(anonymousWords).toEqual(words.map(([, word, category]) => ({ id: expect.any(String), word, category })));

    const [, boFirst] = words.find(([playerId]) => playerId === bo)!;
    const boFirstId = anonymousWords!.find(({ word }) => word === boFirst)!.id;
    expect(await voteOut(server, ada, [boFirstId, 'not-a-word'])).toEqual({ status: 200, body: { ok: true } });
    // A ballot with no word IDs at all.
    expect(await post(server, '/api/round/votes', { key: server.playerKey, playerId: bo })).toEqual({ status: 200, body: { ok: true } });
    const results = (await waitForGame(events, 'multicat', ({ round }) => round.state === 'results')).round;

    expect(results).not.toHaveProperty('anonymousWords');
    expect(results).toMatchObject({ winnerIds: [ada], winnerNames: ['Ada'] });
    expect(results.resultsByPlayer).toMatchObject({
      [ada]: { finalScore: 3, votedOut: 0 },
      [bo]: {
        finalScore: 2,
        votedOut: 1,
        words: [{ word: boFirst, category: round.categories[0], status: 'voted_out', downvotedByNames: ['Ada'] }, {}, {}],
      },
    });
  });

  it('goes straight to results, with no one\'s, when nobody gave a word by the time the clock ran out or everyone finished', async () => {
    const server = await startServer();
    const { ids, events } = await openLobby(server, 'multicat', ['Ada', 'Bo']);

    await beginRound(server, events);
    await moveClock(server, ROUND_MS + CLIENT_GRACE_MS);
    expect((await waitForGame(events, 'multicat', ({ round }) => round.state === 'results')).round.resultsByPlayer).toEqual({});
    const round = await beginRound(server, events);
    const results = await playRound(server, events, round, ids);
    expect(results).toMatchObject({ id: 2, winnerIds: [] });
    expect(results.resultsByPlayer).toEqual({});
  });

  it('ends a round in play or in the vote, back to the lobby where its clock no longer runs, and refuses to end one not started', async () => {
    const server = await startServer();
    const { ids: [ada, bo], events } = await openLobby(server, 'multicat', ['Ada', 'Bo']);
    const ended = { lifecycleStage: 'lobby', round: { id: 0, state: 'idle', letter: null, wordsByPlayer: [] } };

    expect(await gameMaster(server, 'end')).toEqual(refusal('not_active'));
    await beginRound(server, events);
    expect(await gameMaster(server, 'end')).toEqual({ status: 200, body: { ok: true } });
    await waitForGame(events, 'multicat', ({ round }) => round.state === 'idle');
    await moveClock(server, ROUND_MS + CLIENT_GRACE_MS);
    expect(await getState(server)).toMatchObject(ended);

    const { letter, categories: [first] } = await beginRound(server, events);
    await giveWords(server, [[ada, `${letter}word`, first], [bo, `${letter}other`, first]]);
    await moveClock(server, ROUND_MS + CLIENT_GRACE_MS);
    await waitForGame(events, 'multicat', ({ round }) => round.state === 'voting');
    expect(await gameMaster(server, 'end')).toEqual({ status: 200, body: { ok: true } });
    expect(await getState(server)).toMatchObject(ended);
  });

  it('refuses a player\'s own word again for its category while words may not repeat, and takes it once they may', async () => {
    const server = await startServer();
    const { ids: [ada], events } = await openLobby(server, 'multicat', ['Ada', 'Bo']);
    const { letter, categories: [first] } = await beginRound(server, events);
    const alpha = `${letter}lpha`;

    await giveWords(server, [[ada, alpha, first]]);
    // Node bug: the session's used words already hold the player's own word for the category, so
    // giving it again is refused as used in a previous game, though it was used in this one.
    expect(await submitWord(server, ada, alpha, first)).toEqual(refusal('used_in_previous_game', { blockedWord: alpha.toLowerCase() }));
    expect((await put(server, '/api/game-master/word-reuse', { key: server.gameMasterKey, enabled: false })).status).toBe(200);
    expect(await submitWord(server, ada, alpha, first)).toEqual({ status: 200, body: { ok: true, accepted: true } });
  });
});
