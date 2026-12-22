import { describe, it, expect } from 'vitest';
import { fixtureDir, getState, startServer, submitWord, type TestServer } from '../../harness/index.js';
import { beginRound, refusal } from '../categoryclashshared/cases.js';
import {
  giveWords, openLobby, playToVote, roundOf, voteOut, waitForRound, type CategoryClashServerState,
} from '../categoryclashshared/helpers.js';
import { tileWord } from './helpers.js';

/** The only nine-letter word the fixture's answer list holds, so every round's source word. */
const SOURCE_WORD = 'ADULATION';

/**
 * Start a server whose only nine-letter answer word is {@link SOURCE_WORD}.
 * @returns The server.
 */
function startNineDash(): Promise<TestServer> {
  return startServer({ WORDS_DATA_DIR: fixtureDir({ 'answer-words-9.json': JSON.stringify([SOURCE_WORD]) }) });
}

describe('Nine Dash', () => {
  it('refuses words before a round, then deals the source word as nine jumbled tiles, with no letter or categories', async () => {
    const server = await startNineDash();
    const { ids: [ada], events } = await openLobby(server, 'ninedash', ['Ada', 'Bo']);

    expect(await submitWord(server, ada, 'DUAL')).toEqual(refusal({ reason: 'round_not_active' }));
    const round = await beginRound(server, events);
    expect(round).toMatchObject({ sourceWord: SOURCE_WORD, letter: null, categories: [] });
    expect(round.letters!.join('')).not.toBe(SOURCE_WORD);
    expect([...round.letters!].sort()).toEqual([...SOURCE_WORD].sort());
    expect(((await getState(server)) as CategoryClashServerState).settings.categories).toEqual([]);
  });

  it('takes words made from the tiles, each tile used once, and scores each by its length', async () => {
    const server = await startNineDash();
    const { ids: [ada], events } = await openLobby(server, 'ninedash', ['Ada', 'Bo']);
    const round = await beginRound(server, events);

    await giveWords(server, [[ada, tileWord(round, 0, 5)], [ada, 'LOUD']]);
    for (const word of ['Z', 'TT']) {
      expect(await submitWord(server, ada, word), word).toEqual(refusal({ reason: 'invalid_letters' }));
    }
    expect(roundOf(await getState(server)).scoresByPlayer).toEqual({ [ada]: 9 });
  });

  it('refuses a word the player already gave, whatever its case, and one another player gave, naming them', async () => {
    const server = await startNineDash();
    const { ids: [ada, bo], events } = await openLobby(server, 'ninedash', ['Ada', 'Bo']);
    await beginRound(server, events);

    await giveWords(server, [[ada, 'Loud']]);
    expect(await submitWord(server, ada, 'LOUD')).toEqual(refusal({ reason: 'already_used_by_self', blockedWord: 'loud' }));
    expect(await submitWord(server, bo, 'loud')).toEqual(refusal({ reason: 'duplicate', blockedByName: 'Ada' }));
  });

  it('scores the words kept after the vote, doubling the source word whatever its case but not an anagram of it', async () => {
    const server = await startNineDash();
    const { ids: [ada, bo], events } = await openLobby(server, 'ninedash', ['Ada', 'Bo']);
    const round = await beginRound(server, events);
    const votedOut = tileWord(round, 0, 5);

    const { anonymousWords } = await playToVote(server, events, round, [ada, bo], [
      [ada, SOURCE_WORD.toLowerCase()], [ada, votedOut], [bo, 'LAUDATION'], [bo, 'LOUD'],
    ]);
    expect((await voteOut(server, bo, [anonymousWords!.find(({ word }) => word === votedOut)!.id])).status).toBe(200);
    expect((await voteOut(server, ada)).status).toBe(200);

    const { resultsByPlayer } = await waitForRound(events, (next) => next.state === 'results');
    expect(resultsByPlayer).toMatchObject({ [ada]: { finalScore: 18, votedOut: 1 }, [bo]: { finalScore: 13, votedOut: 0 } });
  });
});
