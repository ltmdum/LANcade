import { describe, it, expect } from 'vitest';
import type { SubmitVotesRequest } from '@lancade/shared';
import {
  gameMaster, getState, moveClock, post, startServer, submitWord, type EventStream, type TestServer,
} from '../../harness/index.js';
import {
  THREE_PLAYERS, castVotes, catchAgent, guess, matchOf, openLobby, readyAll, rolesOf, roundEnded, startReveal, voteFor,
  waitForMatch,
} from '../undercovershared/helpers.js';
import { GAME_ID, giveClues, giveCluesBefore, playRound, playToVote, type Match } from './helpers.js';

/** Four players, so one can be ejected mid-round and the game still go on. */
const FOUR_PLAYERS = [...THREE_PLAYERS, 'Di'];

/** How long the game waits on a player before they count as inactive, and can be ejected mid-round. */
const INACTIVE_AFTER_MS = 15_000;

/** Each stage of a round the Game Master can end the game from, and how to play to it. */
const STAGES: [string, (server: TestServer, events: EventStream, ids: string[]) => Promise<unknown>][] = [
  ['the reveal', (server, events) => startReveal(server, events)],
  ['the clues', async (server, events, ids) => {
    await startReveal(server, events);
    return readyAll(server, events, ids);
  }],
  ['the vote', (server, events, ids) => playToVote(server, events, ids)],
  ['between rounds', (server, events, ids) => playRound(server, events, ids)],
];

describe('undercoverAgent', () => {
  describe('lobby', () => {
    it('joins players with a score of 0 each and the default winning score of 5, waiting on nobody', async () => {
      const server = await startServer();
      const { ids } = await openLobby(server, GAME_ID);

      const state = await getState(server);
      expect(state.players.map((player) => player.name)).toEqual(['Ada', 'Bo', 'Cy']);
      expect(state).toMatchObject({ lifecycleStage: 'lobby', gameSettings: { winningScore: 5 } });
      expect(matchOf(state).state).toBe('idle');
      expect(matchOf(state).scores).toEqual({ [ids[0]]: 0, [ids[1]]: 0, [ids[2]]: 0 });

      await moveClock(server, 15_000);
      expect((await getState(server)).inactivePlayerIds).toEqual([]);
    });

    it('refuses to start with fewer than 3 players', async () => {
      const server = await startServer();
      await openLobby(server, GAME_ID, ['Ada', 'Bo']);

      expect(await gameMaster(server, 'start', { durationMs: 60_000 })).toEqual({
        status: 409, body: { error: 'not_enough_players' },
      });
    });

    it('takes a winning score from 1 to 50', async () => {
      const server = await startServer();
      await openLobby(server, GAME_ID);

      for (const winningScore of [1, 50]) {
        expect((await gameMaster(server, 'settings', { settings: { winningScore } })).status).toBe(200);
        expect(await getState(server)).toMatchObject({ gameSettings: { winningScore } });
      }
    });

    it('refuses a winning score that is not a whole number from 1 to 50, and any change during a round', async () => {
      const server = await startServer();
      const { events } = await openLobby(server, GAME_ID);

      for (const winningScore of [0, 51, 2.5]) {
        expect(await gameMaster(server, 'settings', { settings: { winningScore } })).toEqual({
          status: 400, body: { ok: false, reason: 'invalid_value' },
        });
      }
      await startReveal(server, events);
      expect(await gameMaster(server, 'settings', { settings: { winningScore: 10 } })).toEqual({
        status: 400, body: { ok: false, reason: 'game_active' },
      });
      expect(await getState(server)).toMatchObject({ gameSettings: { winningScore: 5 } });
    });
  });

  describe('reveal', () => {
    it('starts a round in the reveal with a secret word, one agent and every score at 0, and tells every page', async () => {
      const server = await startServer();
      const { ids, events } = await openLobby(server, GAME_ID);

      const match = await startReveal(server, events);

      expect(match).toMatchObject({ state: 'reveal', participants: ids, word: expect.any(String) });
      expect(ids).toContain(match.undercoverPlayerId);
      expect(match.scores).toEqual({ [ids[0]]: 0, [ids[1]]: 0, [ids[2]]: 0 });
      expect((await getState(server)).lifecycleStage).toBe('playing');
    });

    it('tells each player their role, and moves to the clues once all are ready, with the same agent', async () => {
      const server = await startServer();
      const { ids, events } = await openLobby(server, GAME_ID);
      const { undercoverPlayerId: agent } = await startReveal(server, events);

      for (const id of ids) {
        const role = id === agent ? 'undercover' : 'civilian';
        expect(await submitWord(server, id, 'REVEAL')).toEqual({ status: 200, body: { ok: true, role, accepted: true } });
      }
      expect(matchOf(await getState(server)).revealedPlayerIds).toEqual(ids);
      await submitWord(server, ids[0], 'READY');
      expect(matchOf(await getState(server)).readyPlayerIds).toEqual([ids[0]]);
      await submitWord(server, ids[1], 'READY');
      await submitWord(server, ids[2], 'READY');

      const clues = await waitForMatch<Match>(events, (match) => match.state === 'submitting');
      expect(clues).toMatchObject({ undercoverPlayerId: agent, currentTurnIndex: 0, currentTurnPlayerId: clues.turnOrder[0] });
      expect([...clues.turnOrder].sort()).toEqual([...ids].sort());
    });

    it('refuses READY before REVEAL, and a second REVEAL', async () => {
      const server = await startServer();
      const { ids, events } = await openLobby(server, GAME_ID);
      await startReveal(server, events);

      expect(await submitWord(server, ids[0], 'READY')).toEqual({ status: 400, body: { ok: false, reason: 'must_reveal_first' } });
      await submitWord(server, ids[0], 'REVEAL');
      expect(await submitWord(server, ids[0], 'REVEAL')).toEqual({ status: 400, body: { ok: false, reason: 'already_revealed' } });
    });
  });

  describe('clues', () => {
    it('takes one clue from each player in turn, then moves to the vote', async () => {
      const server = await startServer();
      const { ids, events } = await openLobby(server, GAME_ID);
      await startReveal(server, events);
      const { turnOrder } = await readyAll<Match>(server, events, ids);

      expect(await submitWord(server, turnOrder[0], 'clue0')).toEqual({ status: 200, body: { ok: true, accepted: true } });
      expect(matchOf(await getState(server))).toMatchObject({ currentTurnIndex: 1, currentTurnPlayerId: turnOrder[1] });
      await submitWord(server, turnOrder[1], 'clue1');
      await submitWord(server, turnOrder[2], 'clue2');

      const voting = await waitForMatch(events, (match) => match.state === 'voting');
      expect(voting.submissions).toEqual(turnOrder.map((playerId, i) => ({
        playerId, playerName: THREE_PLAYERS[ids.indexOf(playerId)], words: [`clue${i}`],
      })));
      expect((await getState(server)).lifecycleStage).toBe('playing');
    });

    it('refuses a clue out of turn, a blank one, and one already given in any case', async () => {
      const server = await startServer();
      const { ids, events } = await openLobby(server, GAME_ID);
      await startReveal(server, events);
      const { turnOrder } = await readyAll<Match>(server, events, ids);

      expect(await submitWord(server, turnOrder[1], 'Hello')).toEqual({ status: 400, body: { ok: false, reason: 'not_your_turn' } });
      expect(await submitWord(server, turnOrder[0], '   ')).toEqual({ status: 400, body: { error: 'word_empty' } });
      await submitWord(server, turnOrder[0], 'Hello');
      expect(await submitWord(server, turnOrder[1], 'hello')).toEqual({ status: 400, body: { ok: false, reason: 'duplicate' } });
    });

    it('refuses a word outside a round, and a vote outside the vote', async () => {
      const server = await startServer();
      const { ids, events } = await openLobby(server, GAME_ID);

      expect(await submitWord(server, ids[0], 'clue')).toEqual({ status: 400, body: { ok: false, reason: 'invalid_state' } });
      await startReveal(server, events);
      expect(await voteFor(server, ids[0], ids[1])).toEqual({ status: 400, body: { ok: false, reason: 'not_voting' } });
    });
  });

  describe('vote', () => {
    it('records a vote, and refuses one for yourself, for someone not in the round, a second one, or from someone not in it', async () => {
      const server = await startServer();
      const { ids, events } = await openLobby(server, GAME_ID);
      await playToVote(server, events, ids);

      expect(await voteFor(server, ids[0], ids[0])).toEqual({ status: 400, body: { ok: false, reason: 'cannot_vote_self' } });
      expect(await voteFor(server, ids[0], 'nonexistent')).toEqual({ status: 400, body: { ok: false, reason: 'invalid_target' } });
      expect(await voteFor(server, ids[0], ids[1])).toEqual({ status: 200, body: { ok: true } });
      expect(matchOf(await getState(server)).votedPlayerIds).toEqual([ids[0]]);
      expect(await voteFor(server, ids[0], ids[1])).toEqual({ status: 400, body: { ok: false, reason: 'already_voted' } });
      // The Game Master may act for anyone, so the game itself refuses a voter who isn't in the round.
      const stranger: SubmitVotesRequest = { key: server.gameMasterKey, playerId: 'nonexistent-player', votes: { targetPlayerId: ids[1] } };
      expect(await post(server, '/api/round/votes', stranger)).toEqual({ status: 400, body: { ok: false, reason: 'not_participant' } });
    });

    it('starts a new vote after a tie, and tells every page', async () => {
      const server = await startServer();
      const { ids, events } = await openLobby(server, GAME_ID);
      await playToVote(server, events, ids);

      await castVotes(server, [[ids[0], ids[1]], [ids[1], ids[2]], [ids[2], ids[0]]]);

      const revote = await waitForMatch(events, (match) => match.currentVoteRound === 2);
      expect(revote).toMatchObject({ state: 'voting', votedPlayerIds: [], voteRounds: [{ isTie: true, targetPlayerId: null }] });
    });

    it('voting out a civilian scores the agent 3 and each player who voted for the agent 1, keeping who voted for whom', async () => {
      const server = await startServer();
      const { ids, events } = await openLobby(server, GAME_ID);
      const { agent, civilians: [caught, other] } = rolesOf(await playToVote(server, events, ids));

      await castVotes(server, [[agent, caught], [other, caught], [caught, agent]]);

      const ended = await waitForMatch(events, (match) => match.state === 'idle');
      expect(ended).toMatchObject({ finishReason: 'wrong_vote', winnerIsUndercover: true, winnerIds: [] });
      expect(ended.voteRounds).toMatchObject([{
        isTie: false,
        targetPlayerId: caught,
        votes: [
          { playerId: agent, targetPlayerId: caught },
          { playerId: other, targetPlayerId: caught },
          { playerId: caught, targetPlayerId: agent },
        ],
      }]);
      expect(ended.scores).toEqual({ [agent]: 3, [caught]: 1, [other]: 0 });
      expect((await getState(server)).lifecycleStage).toBe('between-rounds');
    });

    it('voting out the agent moves to their guess, with the agent and the word public', async () => {
      const server = await startServer();
      const { ids, events } = await openLobby(server, GAME_ID);
      const voting = await playToVote(server, events, ids);

      const guessing = await catchAgent(server, events, voting);

      expect(guessing).toMatchObject({ undercoverPlayerId: voting.undercoverPlayerId, word: voting.word });
      expect((await getState(server)).lifecycleStage).toBe('playing');
    });
  });

  describe('guess', () => {
    it('scores the agent 1 for a right guess in any case, and each player who voted for them 1', async () => {
      const server = await startServer();
      const { ids, events } = await openLobby(server, GAME_ID);
      const voting = await playToVote(server, events, ids);
      const { agent, civilians } = rolesOf(voting);
      const guessing = await catchAgent(server, events, voting);

      const ended = await guess(server, events, guessing, voting.word!.toUpperCase());

      expect(ended).toMatchObject({ state: 'idle', finishReason: 'agent_final_guess_correct', finalGuess: voting.word!.toUpperCase() });
      expect(ended.scores).toEqual({ [agent]: 1, [civilians[0]]: 1, [civilians[1]]: 1 });
    });

    it('scores each civilian 2 for a wrong guess, between rounds, with the word shown', async () => {
      const server = await startServer();
      const { ids, events } = await openLobby(server, GAME_ID);
      const voting = await playToVote(server, events, ids);
      const { agent, civilians } = rolesOf(voting);
      const guessing = await catchAgent(server, events, voting);

      const ended = await guess(server, events, guessing, 'totallyWrong');

      expect(ended).toMatchObject({
        state: 'idle', finishReason: 'agent_final_guess_wrong', winnerIsUndercover: false, finalGuess: 'totallyWrong', word: voting.word,
      });
      expect(ended.scores).toEqual({ [agent]: 0, [civilians[0]]: 2, [civilians[1]]: 2 });
      expect((await getState(server)).lifecycleStage).toBe('between-rounds');
    });

    it('refuses a guess from a civilian, and a blank guess', async () => {
      const server = await startServer();
      const { ids, events } = await openLobby(server, GAME_ID);
      const voting = await playToVote(server, events, ids);
      const { agent, civilians } = rolesOf(voting);
      await catchAgent(server, events, voting);

      expect(await submitWord(server, civilians[0], 'anything')).toEqual({ status: 400, body: { ok: false, reason: 'not_undercover' } });
      expect(await submitWord(server, agent, '   ')).toEqual({ status: 400, body: { error: 'word_empty' } });
    });
  });

  describe('secret word', () => {
    it('ends the round with 2 points to the agent when the agent gives the secret word as a clue, in any case', async () => {
      const server = await startServer();
      const { ids, events } = await openLobby(server, GAME_ID);
      const { word } = await startReveal(server, events);
      const clues = await readyAll<Match>(server, events, ids);
      const { agent, civilians } = rolesOf(clues);

      await giveCluesBefore(server, clues, agent);
      expect(await submitWord(server, agent, word!.toUpperCase())).toEqual({ status: 200, body: { ok: true, accepted: true } });

      const ended = await waitForMatch(events, roundEnded);
      expect(ended).toMatchObject({ state: 'idle', finishReason: 'agent_found_word' });
      expect(ended.scores).toEqual({ [agent]: 2, [civilians[0]]: 0, [civilians[1]]: 0 });
    });

    it('ends the round with 2 points to the agent when a civilian gives the secret word as a clue', async () => {
      const server = await startServer();
      const { ids, events } = await openLobby(server, GAME_ID);
      const { word } = await startReveal(server, events);
      const clues = await readyAll<Match>(server, events, ids);
      const { agent, civilians } = rolesOf(clues);
      const civilian = clues.turnOrder.find((id) => id !== agent)!;

      await giveCluesBefore(server, clues, civilian);
      await submitWord(server, civilian, word!);

      const ended = await waitForMatch(events, roundEnded);
      expect(ended).toMatchObject({ state: 'idle', finishReason: 'civilian_revealed_word' });
      expect(ended.scores).toEqual({ [agent]: 2, [civilians[0]]: 0, [civilians[1]]: 0 });
    });
  });

  describe('winning', () => {
    it("adds each round's points to the totals until someone reaches the winning score", async () => {
      const server = await startServer();
      const { ids, events } = await openLobby(server, GAME_ID);
      await gameMaster(server, 'settings', { settings: { winningScore: 4 } });

      // Round 1: a vote that nobody gets right gives the agent 3, and no one else anything.
      const first = rolesOf(await playToVote(server, events, ids));
      const [caught, other] = first.civilians;
      await castVotes(server, [[first.agent, caught], [other, caught], [caught, other]]);
      const between = await waitForMatch(events, roundEnded);
      expect(between).toMatchObject({ state: 'idle', winnerIds: [] });
      expect(between.scores).toEqual({ [first.agent]: 3, [caught]: 0, [other]: 0 });

      // Round 2: whoever the agent is now, the civilians catch them and they guess right, so 1 each.
      const voting = await playToVote(server, events, ids);
      const ended = await guess(server, events, await catchAgent(server, events, voting), voting.word!);
      expect(ended).toMatchObject({ state: 'finished', winnerIds: [first.agent], winnerNames: [THREE_PLAYERS[ids.indexOf(first.agent)]] });
      expect(ended.scores).toEqual({ [first.agent]: 4, [caught]: 1, [other]: 1 });
      expect((await getState(server)).lifecycleStage).toBe('complete');
      // Node bug: every round starts from an empty match, so the match ID is 1 in every round.
      expect(ended.id).toBe(1);
    });
  });

  describe('end game', () => {
    it('ends the game from any stage of a round, back to the lobby with no scores', async () => {
      const server = await startServer();
      const { ids, events } = await openLobby(server, GAME_ID);

      for (const [stage, playTo] of STAGES) {
        await playTo(server, events, ids);

        expect(await gameMaster(server, 'end'), stage).toEqual({ status: 200, body: { ok: true } });
        const ended = await waitForMatch(events, (match) => match.state === 'idle' && match.finishReason === null);
        expect(ended.scores, stage).toEqual({});
        expect((await getState(server)).lifecycleStage, stage).toBe('lobby');
      }
    });

    it('refuses to end a game that has not started', async () => {
      const server = await startServer();
      await openLobby(server, GAME_ID);

      expect(await gameMaster(server, 'end')).toEqual({ status: 400, body: { ok: false, reason: 'not_active' } });
    });
  });

  describe('holding the game up', () => {
    it('waits on whoever must act: players not yet ready, the clue giver, voters, then the agent', async () => {
      const server = await startServer();
      const { ids, events } = await openLobby(server, GAME_ID);
      const inactive = async () => (await getState(server)).inactivePlayerIds;
      await startReveal(server, events);

      await submitWord(server, ids[0], 'REVEAL');
      await submitWord(server, ids[0], 'READY');
      await moveClock(server, INACTIVE_AFTER_MS);
      expect(await inactive()).toEqual([ids[1], ids[2]].sort());

      const clues = await readyAll<Match>(server, events, [ids[1], ids[2]]);
      await moveClock(server, INACTIVE_AFTER_MS);
      expect(await inactive()).toEqual([clues.turnOrder[0]]);

      const { agent, civilians } = rolesOf(await giveClues(server, events, clues));
      await voteFor(server, civilians[0], agent);
      await moveClock(server, INACTIVE_AFTER_MS);
      expect(await inactive()).toEqual([agent, civilians[1]].sort());

      await castVotes(server, [[civilians[1], agent], [agent, civilians[0]]]);
      await moveClock(server, INACTIVE_AFTER_MS);
      expect(await inactive()).toEqual([agent]);
    });

    it('ends the round with no points when the Game Master ejects the clue giver holding it up', async () => {
      const server = await startServer();
      const { ids, events } = await openLobby(server, GAME_ID, FOUR_PLAYERS);
      await startReveal(server, events);
      const { turnOrder: [stuck] } = await readyAll<Match>(server, events, ids);
      await moveClock(server, INACTIVE_AFTER_MS);

      expect(await gameMaster(server, 'eject', { playerId: stuck })).toEqual({ status: 200, body: { ok: true } });

      const ended = await waitForMatch(events, roundEnded);
      expect(ended.finishReason).toBe('player_ejected');
      expect(ended.roundPoints).toEqual({});
      expect(ended.scores).toEqual(Object.fromEntries(ids.filter((id) => id !== stuck).map((id) => [id, 0])));
      expect(await getState(server)).toMatchObject({ lifecycleStage: 'between-rounds', inactivePlayerIds: [] });
    });

    it('ends the round when the Game Master ejects the agent holding up their guess, and plays the next one without them', async () => {
      const server = await startServer();
      const { ids, events } = await openLobby(server, GAME_ID, FOUR_PLAYERS);
      const { agent } = rolesOf(await catchAgent(server, events, await playToVote(server, events, ids)));
      await moveClock(server, INACTIVE_AFTER_MS);

      expect(await gameMaster(server, 'eject', { playerId: agent })).toEqual({ status: 200, body: { ok: true } });

      expect(await waitForMatch(events, roundEnded)).toMatchObject({ finishReason: 'player_ejected' });
      expect((await startReveal(server, events)).participants).toEqual(ids.filter((id) => id !== agent));
    });
  });
});
