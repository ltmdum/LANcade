import { describe, it, expect } from 'vitest';
import {
  gameMaster, join, moveClock, openEvents, startServer, submitWord, vote, type TestServer,
} from '../../harness/index.js';
import {
  finishRound, joinMindMatch, mindMatchState, playRound, startRound, submitWords, type MindMatchServerState, type PlayerWord,
} from './helpers.js';

describe('mind match', () => {
  it('starts a round once 3 players have joined, with a prompt and a score of 0 for each', async () => {
    const server = await startServer();
    const [ada, bo] = await joinMindMatch(server, ['Ada', 'Bo']);
    const events = await openEvents(server);

    expect(await gameMaster(server, 'start', { durationMs: 60_000 })).toEqual({
      status: 409, body: { error: 'not_enough_players' },
    });
    const { playerId: cy } = await join(server, 'Cy');
    expect(await mindMatchState(server)).toMatchObject({ lifecycleStage: 'lobby', scores: { [ada]: 0, [bo]: 0, [cy]: 0 } });
    const { round, lifecycleStage } = await startRound(server, events);

    expect(lifecycleStage).toBe('playing');
    expect(round).toMatchObject({ id: 1, state: 'submitting', submittedPlayerIds: [] });
    expect(round.prompt).toMatchObject({ text: expect.any(String), blankPosition: expect.stringMatching(/^(before|after)$/) });
  });

  it('refuses a word outside a round and an empty word, and keeps only the last word a player sends', async () => {
    const server = await startServer();
    const [ada, bo, cy] = await joinMindMatch(server, ['Ada', 'Bo', 'Cy']);
    const events = await openEvents(server);

    expect(await submitWord(server, ada, 'first')).toEqual({ status: 400, body: { ok: false, reason: 'round_not_active' } });
    await startRound(server, events);
    expect(await submitWord(server, ada, '   ')).toEqual({ status: 400, body: { error: 'word_empty' } });
    expect(await submitWord(server, ada, 'first')).toEqual({ status: 200, body: { ok: true, accepted: true } });
    const { round } = await submitWords(server, [[ada, 'second']]);
    expect(round).toMatchObject({ state: 'submitting', submittedPlayerIds: [ada], submissions: [] });

    const { scores } = await submitWords(server, [[bo, 'second'], [cy, 'first']]);
    expect(scores).toEqual({ [ada]: 3, [bo]: 3, [cy]: 0 });
  });

  it('scores 3 each for a pair, 1 each for three or more whatever the case, and nothing for a word unlike any other', async () => {
    const server = await startServer();
    const [ada, bo, cy] = await joinMindMatch(server, ['Ada', 'Bo', 'Cy']);
    const events = await openEvents(server);

    const pair = await playRound(server, events, [[ada, 'match'], [bo, 'match'], [cy, 'zebra']]);
    expect(pair).toMatchObject({ lifecycleStage: 'between-rounds', scores: { [ada]: 3, [bo]: 3, [cy]: 0 }, winnerIds: [] });
    expect(pair.round).toMatchObject({
      state: 'results',
      claims: [],
      result: {
        groups: [
          { word: 'match', playerIds: [ada, bo], playerNames: ['Ada', 'Bo'], points: 3 },
          { word: 'zebra', playerIds: [cy], playerNames: ['Cy'], points: 0 },
        ],
        scoreChanges: { [ada]: 3, [bo]: 3, [cy]: 0 },
      },
    });

    const three = await playRound(server, events, [[ada, 'Test'], [bo, 'TEST'], [cy, 'test']]);
    expect(three.round.result?.groups).toEqual([{ word: 'Test', playerIds: [ada, bo, cy], playerNames: ['Ada', 'Bo', 'Cy'], points: 1 }]);
    expect(three.scores).toEqual({ [ada]: 4, [bo]: 4, [cy]: 1 });

    const unlike = await playRound(server, events, [[ada, 'apple'], [bo, 'zebra'], [cy, 'music']]);
    expect(unlike).toMatchObject({ round: { state: 'results' }, scores: { [ada]: 4, [bo]: 4, [cy]: 1 }, winnerIds: [] });
  });

  it('ends in a tie between the highest scorers once they pass the winning score of 25', async () => {
    const server = await startServer();
    const [ada, bo, cy, di, ed] = await joinMindMatch(server, ['Ada', 'Bo', 'Cy', 'Di', 'Ed']);
    const events = await openEvents(server);
    const words: PlayerWord[] = [[ada, 'match'], [bo, 'match'], [cy, 'other'], [di, 'other'], [ed, 'other']];

    for (let round = 1; round <= 8; round++) await playRound(server, events, words);
    expect(await mindMatchState(server)).toMatchObject({ scores: { [ada]: 24 }, winnerIds: [] });
    const won = await playRound(server, events, words);

    expect(won).toMatchObject({ lifecycleStage: 'complete', scores: { [ada]: 27, [bo]: 27, [cy]: 9 } });
    expect([won.winnerIds, won.winnerNames]).toEqual([[ada, bo], ['Ada', 'Bo']]);
  });

  it('takes a winning score set in the lobby, where the one highest scorer past it wins and the game is complete until ended', async () => {
    const server = await startServer();
    const [ada, bo, cy] = await joinMindMatch(server, ['Ada', 'Bo', 'Cy']);
    const events = await openEvents(server);

    expect(await gameMaster(server, 'settings', { settings: { winningScore: 5 } })).toEqual({ status: 200, body: { ok: true } });
    await events.waitForState((state) => (state as MindMatchServerState).gameSettings.winningScore === 5);
    await playRound(server, events, [[ada, 'match'], [bo, 'match'], [cy, 'zebra']]);
    const won = await playRound(server, events, [[ada, 'match'], [bo, 'zebra'], [cy, 'match']]);

    expect(won).toMatchObject({
      lifecycleStage: 'complete', scores: { [ada]: 6, [bo]: 3, [cy]: 3 }, winnerIds: [ada], winnerNames: ['Ada'],
    });
    expect((await gameMaster(server, 'end')).status).toBe(200);
    expect((await mindMatchState(server)).lifecycleStage).toBe('lobby');
  });

  it('refuses a winning score that is not a whole number from 5 to 100, an unknown setting, and any change once a round starts', async () => {
    const server = await startServer();
    await joinMindMatch(server, ['Ada', 'Bo', 'Cy']);
    const events = await openEvents(server);
    const refusal = (reason: string) => ({ status: 400, body: { ok: false, reason } });

    for (const winningScore of [4, 101, 2.5, -1]) {
      expect(await gameMaster(server, 'settings', { settings: { winningScore } }), `${winningScore}`).toEqual(refusal('invalid_value'));
    }
    expect(await gameMaster(server, 'settings', { settings: { rounds: 42 } })).toEqual(refusal('unknown_setting'));
    await startRound(server, events);
    expect(await gameMaster(server, 'settings', { settings: { winningScore: 10 } })).toEqual(refusal('game_active'));
    expect((await mindMatchState(server)).gameSettings).toEqual({ winningScore: 25 });
  });

  it('ends a game in play or at its results, back to the lobby with no scores, and refuses to end one not started', async () => {
    const server = await startServer();
    const [ada, bo, cy] = await joinMindMatch(server, ['Ada', 'Bo', 'Cy']);
    const events = await openEvents(server);
    const ended = { lifecycleStage: 'lobby', round: { id: 0, state: 'idle', prompt: null, result: null }, scores: {}, winnerIds: [] };

    expect(await gameMaster(server, 'end')).toEqual({ status: 400, body: { ok: false, reason: 'not_active' } });
    await startRound(server, events);
    expect(await gameMaster(server, 'end')).toEqual({ status: 200, body: { ok: true } });
    expect(await mindMatchState(server)).toMatchObject(ended);

    expect((await playRound(server, events, [[ada, 'same'], [bo, 'same'], [cy, 'same']])).scores).toEqual({ [ada]: 1, [bo]: 1, [cy]: 1 });
    expect((await gameMaster(server, 'end')).status).toBe(200);
    expect(await mindMatchState(server)).toMatchObject(ended);
  });

  it('offers a claim to each player whose word is like another word, and refuses a claim or skip from anyone else', async () => {
    const server = await startServer();
    const [ada, bo, cy, di] = await joinMindMatch(server, ['Ada', 'Bo', 'Cy', 'Di']);
    const events = await openEvents(server);

    const { round, lifecycleStage } = await playRound(server, events, [[ada, 'same'], [bo, 'same'], [cy, 'sane'], [di, 'zebra']]);

    expect(lifecycleStage).toBe('playing');
    expect(round).toMatchObject({
      state: 'claiming',
      submissions: [
        { playerId: ada, playerName: 'Ada', word: 'same' }, { playerId: bo, playerName: 'Bo', word: 'same' },
        { playerId: cy, playerName: 'Cy', word: 'sane' }, { playerId: di, playerName: 'Di', word: 'zebra' },
      ],
      claimableTargets: { [ada]: ['sane'], [bo]: ['sane'], [cy]: ['same'] },
    });
    expect(await submitWord(server, di, 'same')).toEqual({ status: 400, body: { ok: false, reason: 'no_claimable_targets' } });
    expect(await finishRound(server, di, round.id)).toEqual({ status: 400, body: { ok: false, reason: 'no_action_required' } });
    expect(await submitWord(server, cy, 'zebra')).toEqual({ status: 400, body: { ok: false, reason: 'target_not_similar_enough' } });
  });

  it('accepts a claim on a pair that one of the pair backs and the other skips, merging the claimant in, and scores it once results are shown', async () => {
    const server = await startServer();
    const [ada, bo, cy] = await joinMindMatch(server, ['Ada', 'Bo', 'Cy']);
    const events = await openEvents(server);
    const { round } = await playRound(server, events, [[ada, 'same'], [bo, 'same'], [cy, 'sane']]);

    await submitWords(server, [[cy, 'same'], [ada, 'sane']]);
    expect((await finishRound(server, bo, round.id)).status).toBe(200);
    const settled = await mindMatchState(server);

    expect(settled).toMatchObject({ lifecycleStage: 'playing', scores: { [ada]: 0, [bo]: 0, [cy]: 0 } });
    expect(settled.round).toMatchObject({ state: 'voting_results', result: { groups: [{ word: 'same', playerIds: [ada, bo, cy], points: 1 }] } });
    expect(settled.round.claims).toEqual([{
      claimantId: cy, claimantName: 'Cy', claimantWord: 'sane', targetWord: 'same', targetPlayerIds: [ada, bo],
      votes: { [cy]: 'accept', [ada]: 'accept', [bo]: 'reject' }, resolved: true, accepted: true, isMutual: false,
      involvedPlayers: { [cy]: 'sane', [ada]: 'same', [bo]: 'same' },
    }]);
    expect((await finishRound(server, cy, round.id)).status).toBe(200);
    expect(await mindMatchState(server)).toMatchObject({
      lifecycleStage: 'between-rounds', round: { state: 'results' }, scores: { [ada]: 1, [bo]: 1, [cy]: 1 },
    });
  });

  it('waits for every claim, then puts each to a vote of every player in turn, the claims counting as accepts', async () => {
    const server = await startServer();
    const [ada, bo, cy, di] = await joinMindMatch(server, ['Ada', 'Bo', 'Cy', 'Di']);
    const events = await openEvents(server);
    await playRound(server, events, [[ada, 'same'], [bo, 'same'], [cy, 'sane'], [di, 'sage']]);

    expect((await submitWords(server, [[cy, 'same'], [di, 'same'], [ada, 'sane']])).round.state).toBe('claiming');
    const { round } = await submitWords(server, [[bo, 'sage']]);
    expect(round).toMatchObject({ state: 'voting', currentClaimIndex: 0 });
    expect(round.claims.map(({ claimantWord, targetWord, votes }) => ({ claimantWord, targetWord, votes }))).toEqual([
      { claimantWord: 'sane', targetWord: 'same', votes: { [cy]: 'accept', [ada]: 'accept' } },
      { claimantWord: 'sage', targetWord: 'same', votes: { [di]: 'accept', [bo]: 'accept' } },
    ]);
    expect(await vote(server, ada, 'accept')).toEqual({ status: 400, body: { ok: false, reason: 'already_voted' } });

    await votes(server, [[bo, 'reject'], [di, 'accept']]);
    expect((await mindMatchState(server)).round).toMatchObject({ state: 'voting', currentClaimIndex: 1, claims: [{ accepted: true }, {}] });
    await votes(server, [[ada, 'reject'], [cy, 'accept']]);
    expect((await mindMatchState(server)).round).toMatchObject({
      state: 'voting_results',
      claims: [{ accepted: true }, { resolved: true, accepted: true }],
      result: { groups: [{ word: 'same', playerIds: [ada, bo, cy, di], points: 1 }] },
    });
  });

  it('rejects a claim with only half the votes, whether voted on or settled by the claims and skips alone', async () => {
    const server = await startServer();
    const [ada, bo, cy, di] = await joinMindMatch(server, ['Ada', 'Bo', 'Cy', 'Di']);
    const events = await openEvents(server);
    const voted = await playRound(server, events, [[ada, 'same'], [bo, 'same'], [cy, 'sane'], [di, 'sage']]);
    await submitWords(server, [[cy, 'same'], [di, 'same'], [ada, 'sane']]);
    await finishRound(server, bo, voted.round.id);

    expect((await mindMatchState(server)).round.claims.map((claim) => claim.votes)).toEqual([
      { [cy]: 'accept', [ada]: 'accept', [bo]: 'reject' }, { [di]: 'accept', [bo]: 'reject' },
    ]);
    await votes(server, [[di, 'reject'], [ada, 'reject'], [cy, 'accept']]);
    expect((await mindMatchState(server)).round).toMatchObject({
      state: 'voting_results', claims: [{ accepted: false }, { resolved: true, accepted: false }],
      result: { groups: [{ word: 'same', points: 3 }, { word: 'sane', points: 0 }, { word: 'sage', points: 0 }] },
    });

    const settled = await playRound(server, events, [[ada, 'same'], [bo, 'same'], [cy, 'same'], [di, 'sane']]);
    await submitWords(server, [[di, 'same'], [ada, 'sane']]);
    await finishRound(server, bo, settled.round.id);
    await finishRound(server, cy, settled.round.id);
    expect((await mindMatchState(server)).round).toMatchObject({ state: 'voting_results', claims: [{ resolved: true, accepted: false }] });
  });

  it('puts a claim between two words nobody shared to the vote, passing when both claim each other and failing one-sided', async () => {
    const server = await startServer();
    const [ada, bo, cy] = await joinMindMatch(server, ['Ada', 'Bo', 'Cy']);
    const events = await openEvents(server);
    const words: PlayerWord[] = [[ada, 'cat'], [bo, 'car'], [cy, 'cap']];

    const mutual = await playRound(server, events, words);
    await submitWords(server, [[ada, 'car'], [bo, 'cat']]);
    await finishRound(server, cy, mutual.round.id);
    expect((await mindMatchState(server)).round).toMatchObject({
      state: 'voting', claims: [{ claimantId: ada, targetPlayerIds: [bo], isMutual: false, votes: { [ada]: 'accept', [bo]: 'accept' } }],
    });
    expect(await vote(server, bo, 'accept')).toEqual({ status: 400, body: { ok: false, reason: 'already_voted' } });
    expect(await vote(server, cy, 'accept')).toEqual({ status: 200, body: { ok: true } });
    expect((await mindMatchState(server)).round).toMatchObject({
      state: 'voting_results', claims: [{ accepted: true }], result: { groups: [{ word: 'car', playerIds: [ada, bo], points: 3 }, {}] },
    });

    const oneSided = await playRound(server, events, words);
    await submitWords(server, [[ada, 'car']]);
    await finishRound(server, bo, oneSided.round.id);
    await finishRound(server, cy, oneSided.round.id);
    expect((await mindMatchState(server)).round).toMatchObject({ state: 'voting', claims: [{ votes: { [ada]: 'accept', [bo]: 'reject' } }] });
    await votes(server, [[cy, 'reject']]);
    expect((await mindMatchState(server)).round).toMatchObject({ state: 'voting_results', claims: [{ accepted: false }] });
  });

  it('has no vote when everyone offered a claim skips, and accepts a claim a pair makes over the skipping player', async () => {
    const server = await startServer();
    const [ada, bo, cy] = await joinMindMatch(server, ['Ada', 'Bo', 'Cy']);
    const events = await openEvents(server);
    const words: PlayerWord[] = [[ada, 'same'], [bo, 'same'], [cy, 'sane']];

    const skipped = await playRound(server, events, words);
    for (const player of [cy, ada, bo]) expect((await finishRound(server, player, skipped.round.id)).status).toBe(200);
    expect(await mindMatchState(server)).toMatchObject({ round: { state: 'results', claims: [] }, scores: { [ada]: 3, [bo]: 3, [cy]: 0 } });

    const claimed = await playRound(server, events, words);
    await submitWords(server, [[ada, 'sane'], [bo, 'sane']]);
    await finishRound(server, cy, claimed.round.id);
    expect((await mindMatchState(server)).round).toMatchObject({
      state: 'voting_results',
      claims: [{ claimantWord: 'same', targetWord: 'sane', votes: { [ada]: 'accept', [bo]: 'accept', [cy]: 'reject' }, accepted: true }],
      result: { groups: [{ word: 'sane', playerIds: [ada, bo, cy], points: 1 }] },
    });
  });

  describe('holding the game up', () => {
    /** How long the game waits on a player before they hold it up, and may be ejected. */
    const HOLDS_UP_AFTER_MS = 15_000;

    it('marks the players who have not sent a word, and carries on without an ejected one, who scores nothing', async () => {
      const server = await startServer();
      const [ada, bo, cy, di] = await joinMindMatch(server, ['Ada', 'Bo', 'Cy', 'Di']);
      const events = await openEvents(server);

      await playRound(server, events, [[ada, 'apple'], [bo, 'apple']]);
      await moveClock(server, HOLDS_UP_AFTER_MS);
      expect((await mindMatchState(server)).inactivePlayerIds).toEqual([cy, di].sort());
      expect((await submitWords(server, [[cy, 'zebra']])).inactivePlayerIds).toEqual([di]);
      expect(await gameMaster(server, 'eject', { playerId: di })).toEqual({ status: 200, body: { ok: true } });

      const state = await mindMatchState(server);
      expect(state).toMatchObject({ round: { state: 'results' }, scores: { [ada]: 3, [bo]: 3, [cy]: 0 } });
      expect(state.scores).not.toHaveProperty(di);
    });

    it('marks the players who have not acted on a claim, and still counts an ejected one\'s word for the others', async () => {
      const server = await startServer();
      const [ada, bo, cy, di] = await joinMindMatch(server, ['Ada', 'Bo', 'Cy', 'Di']);
      const events = await openEvents(server);

      const { round } = await playRound(server, events, [[ada, 'apple'], [di, 'apple'], [bo, 'apples'], [cy, 'zebra']]);
      await moveClock(server, HOLDS_UP_AFTER_MS);
      expect((await mindMatchState(server)).inactivePlayerIds).toEqual([ada, bo, di].sort());
      await finishRound(server, ada, round.id);
      await finishRound(server, bo, round.id);
      expect((await mindMatchState(server)).inactivePlayerIds).toEqual([di]);
      expect((await gameMaster(server, 'eject', { playerId: di })).status).toBe(200);

      const state = await mindMatchState(server);
      expect(state).toMatchObject({ round: { state: 'results' }, scores: { [ada]: 3, [bo]: 0, [cy]: 0 } });
      expect(state.scores).not.toHaveProperty(di);
      expect(state.round.result?.groups[0]).toMatchObject({ word: 'apple', playerNames: ['Ada', 'Di'] });
    });

    it('marks the players who have not voted on a claim, and settles it without an ejected one', async () => {
      const server = await startServer();
      const [ada, bo, cy, di] = await joinMindMatch(server, ['Ada', 'Bo', 'Cy', 'Di']);
      const events = await openEvents(server);

      const { round } = await playRound(server, events, [[ada, 'apple'], [bo, 'apples'], [cy, 'zebra'], [di, 'mango']]);
      await submitWords(server, [[bo, 'apple']]);
      await finishRound(server, ada, round.id);
      await moveClock(server, HOLDS_UP_AFTER_MS);
      expect(await mindMatchState(server)).toMatchObject({ round: { state: 'voting' }, inactivePlayerIds: [cy, di].sort() });
      await votes(server, [[cy, 'accept']]);
      expect((await gameMaster(server, 'eject', { playerId: di })).status).toBe(200);

      expect(await mindMatchState(server)).toMatchObject({
        round: { state: 'voting_results', claims: [{ accepted: true }] }, inactivePlayerIds: [],
      });
    });
  });
});

/**
 * Send votes on the claim being voted on, each accepted.
 * @param server The server.
 * @param ballots Each voter and their decision, in turn.
 */
async function votes(server: TestServer, ballots: [string, 'accept' | 'reject'][]): Promise<void> {
  for (const [playerId, decision] of ballots) expect((await vote(server, playerId, decision)).status).toBe(200);
}
