import { describe, it, expect } from 'vitest';
import type { ServerState } from '@lancade/shared';
import { gameMaster, getState, moveClock, startServer, submitWord } from '../../harness/index.js';
import {
  castVotes, catchAgent, guess, matchOf, openLobby, readyAll, roundEnded, rolesOf, startReveal, voteFor, waitForMatch,
} from '../undercovershared/helpers.js';
import { GAME_ID, giveClues, playRound, playToVote, type Match } from './helpers.js';

/** Four players, the most these cases need. */
const FOUR_PLAYERS = ['Ada', 'Bo', 'Cy', 'Di'];

/** How long the game waits on a player before they hold it up. */
const HOLD_UP_MS = 15_000;

/**
 * Double Bluff's match in a state.
 * @param state A state while Double Bluff is the game.
 * @returns The match.
 */
function match(state: ServerState): Match {
  return matchOf<Match>(state);
}

/**
 * A game's refusal, as a round or Game Master route answers it.
 * @param reason The game's reason.
 * @returns The status and body.
 */
function refusal(reason: string) {
  return { status: 400, body: { ok: false, reason } };
}

/**
 * A player's name.
 * @param state Any state.
 * @param playerId The player.
 * @returns Their name.
 */
function nameOf(state: ServerState, playerId: string): string {
  return state.players.find((player) => player.id === playerId)!.name;
}

describe('doubleBluff', () => {
  describe('round start', () => {
    it('refuses to start with fewer than 3 players', async () => {
      const server = await startServer();
      await openLobby(server, GAME_ID, ['Ada', 'Bo']);

      expect(await gameMaster(server, 'start', { durationMs: 60_000 }))
        .toEqual({ status: 409, body: { error: 'not_enough_players' } });
    });

    it('starts in the reveal with a secret word and every score at 0, and refuses settings until the game ends', async () => {
      const server = await startServer();
      const { ids, events } = await openLobby(server, GAME_ID);

      expect(await startReveal<Match>(server, events)).toMatchObject({
        id: 1,
        state: 'reveal',
        word: expect.any(String),
        scores: Object.fromEntries(ids.map((id) => [id, 0])),
      });
      expect(await gameMaster(server, 'settings', { settings: { winningScore: 10 } })).toEqual(refusal('game_active'));
    });
  });

  describe('settings', () => {
    it('has a winning score of 5 that the Game Master can set to a whole number from 1 to 50', async () => {
      const server = await startServer();
      await openLobby(server, GAME_ID);
      expect(await getState(server)).toMatchObject({ gameSettings: { winningScore: 5 } });

      for (const winningScore of [0, 51, 2.5]) {
        expect(await gameMaster(server, 'settings', { settings: { winningScore } }), `${winningScore}`)
          .toEqual(refusal('invalid_value'));
      }
      for (const winningScore of [1, 50]) {
        expect((await gameMaster(server, 'settings', { settings: { winningScore } })).status).toBe(200);
        expect(await getState(server)).toMatchObject({ gameSettings: { winningScore } });
      }
    });
  });

  describe('reveal phase', () => {
    it('tells each player their role, one of them the agent, and starts the first clues once everyone is ready', async () => {
      const server = await startServer();
      const { ids, events } = await openLobby(server, GAME_ID);
      const { agent } = rolesOf(await startReveal(server, events));

      const replies = [];
      for (const id of ids) replies.push((await submitWord(server, id, 'REVEAL')).body);
      expect(replies).toEqual(ids.map((id) => ({ ok: true, role: id === agent ? 'undercover' : 'civilian', accepted: true })));
      expect((await submitWord(server, ids[0], 'READY')).status).toBe(200);
      expect(match(await getState(server)))
        .toMatchObject({ state: 'reveal', revealedPlayerIds: ids, readyPlayerIds: [ids[0]] });

      for (const id of ids.slice(1)) await submitWord(server, id, 'READY');
      expect(match(await getState(server))).toMatchObject({ state: 'submitting', cluePhase: 1 });
    });

    it('refuses a second reveal, and ready before reveal', async () => {
      const server = await startServer();
      const { ids: [ada, bo], events } = await openLobby(server, GAME_ID);
      await startReveal(server, events);
      await submitWord(server, ada, 'REVEAL');

      expect(await submitWord(server, ada, 'REVEAL')).toEqual(refusal('already_revealed'));
      expect(await submitWord(server, bo, 'READY')).toEqual(refusal('must_reveal_first'));
    });
  });

  describe('clue wave 1', () => {
    it("takes one clue from each player in any order, the same word too, then shows the agent the civilians' clues", async () => {
      const server = await startServer();
      const { ids, events } = await openLobby(server, GAME_ID);
      const { agent, civilians } = rolesOf(await startReveal(server, events));
      await readyAll(server, events, ids);

      await giveClues(server, [[civilians[1], 'twin1'], [agent, 'twin1']]);
      expect(match(await getState(server)))
        .toMatchObject({ state: 'submitting', cluePhase: 1, submittedPlayerIds: [civilians[1], agent], firstClues: [] });

      await giveClues(server, [[civilians[0], 'solo1']]);
      const { firstClues, ...wave } = match(await getState(server));
      expect(wave).toMatchObject({ state: 'submitting', cluePhase: 2, submittedPlayerIds: [] });
      expect([...firstClues].sort()).toEqual(['solo1', 'twin1']);
    });

    it('refuses a blank clue and a second clue in the same wave', async () => {
      const server = await startServer();
      const { ids, events } = await openLobby(server, GAME_ID);
      await startReveal(server, events);
      await readyAll(server, events, ids);

      expect(await submitWord(server, ids[0], '   ')).toEqual({ status: 400, body: { error: 'word_empty' } });
      await giveClues(server, [[ids[0], 'first1']]);
      expect(await submitWord(server, ids[0], 'second1')).toEqual(refusal('already_submitted'));
    });
  });

  describe('the secret word as a clue', () => {
    it('ends the round with 2 points for the agent when anyone gives the secret word, in either wave', async () => {
      for (const wave of [1, 2]) {
        for (const [giver, finishReason] of [['civilian', 'civilian_revealed_word'], ['agent', 'agent_found_word']]) {
          const server = await startServer();
          const { ids, events } = await openLobby(server, GAME_ID);
          const reveal = await startReveal(server, events);
          const { agent, civilians } = rolesOf(reveal);
          await readyAll(server, events, ids);
          if (wave === 2) await giveClues(server, ids.map((id, i): [string, string] => [id, `first${i}`]));

          const scenario = `the ${giver} in wave ${wave}`;
          expect((await submitWord(server, giver === 'agent' ? agent : civilians[0], reveal.word!)).status, scenario).toBe(200);
          expect(await waitForMatch(events, roundEnded), scenario).toMatchObject({
            state: 'idle', finishReason, winnerIsUndercover: true, scores: { [agent]: 2, [civilians[0]]: 0, [civilians[1]]: 0 },
          });
        }
      }
    });
  });

  describe('clue wave 2', () => {
    it("refuses a player's own first clue, and from the agent a civilian's, but takes any other word", async () => {
      const server = await startServer();
      const { ids, events } = await openLobby(server, GAME_ID);
      const { agent, civilians: [one, two] } = rolesOf(await startReveal(server, events));
      await readyAll(server, events, ids);
      await giveClues(server, [[agent, 'agent1'], [one, 'one1'], [two, 'two1']]);

      expect(await submitWord(server, one, 'ONE1')).toEqual(refusal('duplicate_first_clue'));
      expect(await submitWord(server, agent, 'two1')).toEqual(refusal('duplicate_first_clue'));
      await giveClues(server, [[one, 'same2'], [agent, 'Same2'], [two, 'one1']]);
      expect(match(await getState(server)).state).toBe('voting');
    });

    it("goes to the vote showing one of each civilian's two clues, and the agent's second clue", async () => {
      const server = await startServer();
      const { ids, events } = await openLobby(server, GAME_ID);
      const { agent, civilians } = rolesOf(await startReveal(server, events));
      await readyAll(server, events, ids);
      await giveClues(server, [[agent, 'agent1'], ...civilians.map((id, i): [string, string] => [id, `civilian${i}-1`])]);
      await giveClues(server, [[agent, 'agent2'], ...civilians.map((id, i): [string, string] => [id, `civilian${i}-2`])]);

      const voting = await waitForMatch<Match>(events, (next) => next.state === 'voting');
      expect(voting.firstClues).toEqual([]);
      const byPlayer = new Map(voting.submissions.map((submission) => [submission.playerId, submission]));
      expect(byPlayer.get(agent)).toMatchObject({ clues: ['agent2'], displayedClue: 'agent2' });
      civilians.forEach((id, i) => {
        const { clues, displayedClue } = byPlayer.get(id)!;
        expect(clues).toEqual([`civilian${i}-1`, `civilian${i}-2`]);
        expect(clues).toContain(displayedClue);
      });
    });

    it("shows no word twice when showing a civilian's other clue avoids it", async () => {
      // Each civilian's two clues: a shared first clue, then one's first clue as the other's second.
      const scenarios = [[['same1', 'one2'], ['same1', 'two2']], [['same1', 'one2'], ['two1', 'same1']]];
      for (const [oneClues, twoClues] of scenarios) {
        const server = await startServer();
        const { ids, events } = await openLobby(server, GAME_ID);
        const { agent, civilians: [one, two] } = rolesOf(await startReveal(server, events));
        await readyAll(server, events, ids);
        await giveClues(server, [[agent, 'agent1'], [one, oneClues[0]], [two, twoClues[0]]]);
        await giveClues(server, [[agent, 'agent2'], [one, oneClues[1]], [two, twoClues[1]]]);

        const voting = await waitForMatch<Match>(events, (next) => next.state === 'voting');
        const shown = new Set(voting.submissions.map((submission) => submission.displayedClue));
        expect(shown.size, `${oneClues} and ${twoClues}`).toBe(3);
      }
    });
  });

  describe('voting phase', () => {
    it('takes one vote from each player for another player, only during the vote', async () => {
      const server = await startServer();
      const { ids, events } = await openLobby(server, GAME_ID);
      const [ada, bo, cy] = ids;
      expect(await voteFor(server, ada, bo)).toEqual(refusal('not_voting'));
      await playToVote(server, events, ids);

      expect(await voteFor(server, ada, ada)).toEqual(refusal('cannot_vote_self'));
      expect(await voteFor(server, ada, 'nobody')).toEqual(refusal('invalid_target'));
      expect((await voteFor(server, bo, ada)).status).toBe(200);
      expect(match(await getState(server))).toMatchObject({ votedPlayerIds: [bo], currentVoteRound: 1 });
      expect(await voteFor(server, bo, cy)).toEqual(refusal('already_voted'));
    });

    it('votes again after a tie, sending the new vote round on the event stream', async () => {
      const server = await startServer();
      const { ids, events } = await openLobby(server, GAME_ID);
      const [ada, bo, cy] = ids;
      await playToVote(server, events, ids);

      await castVotes(server, [[ada, bo], [bo, cy], [cy, ada]]);
      expect(await waitForMatch<Match>(events, (next) => next.currentVoteRound === 2))
        .toMatchObject({ state: 'voting', voteRounds: [{ isTie: true, targetPlayerId: null }] });
    });

    it('gives the agent 3 points, and 1 to each correct voter, when the vote catches a civilian', async () => {
      const server = await startServer();
      const { ids, events } = await openLobby(server, GAME_ID);
      const { agent, civilians: [one, two] } = rolesOf(await playToVote(server, events, ids));

      await castVotes(server, [[agent, one], [two, one], [one, agent]]);
      expect(await waitForMatch(events, roundEnded)).toMatchObject({
        finishReason: 'wrong_vote', winnerIsUndercover: true, scores: { [agent]: 3, [one]: 1, [two]: 0 },
      });
    });
  });

  describe('guessing phase', () => {
    it('lets only a caught agent guess, and a right guess scores 1 for the agent and each correct voter', async () => {
      const server = await startServer();
      const { ids, events } = await openLobby(server, GAME_ID);
      const guessing = await catchAgent(server, events, await playToVote(server, events, ids));
      const { civilians } = rolesOf(guessing);

      expect(await submitWord(server, civilians[0], guessing.word!)).toEqual(refusal('not_undercover'));
      expect(await guess(server, events, guessing, guessing.word!)).toMatchObject({
        state: 'idle', finishReason: 'agent_final_guess_correct', winnerIsUndercover: true,
        scores: Object.fromEntries(ids.map((id) => [id, 1])),
      });
    });

    it('scores 2 for each civilian who voted for the agent when the agent guesses wrong', async () => {
      const server = await startServer();
      const { ids, events } = await openLobby(server, GAME_ID);

      const ended = await playRound(server, events, ids, 'wrong1');
      const { agent, civilians: [one, two] } = rolesOf(ended);
      expect(ended).toMatchObject({
        finishReason: 'agent_final_guess_wrong', winnerIsUndercover: false, scores: { [agent]: 0, [one]: 2, [two]: 2 },
      });
    });
  });

  describe('game end', () => {
    it('wins the game for the highest scorer once anyone reaches the winning score', async () => {
      const server = await startServer();
      const { ids, events } = await openLobby(server, GAME_ID);
      await gameMaster(server, 'settings', { settings: { winningScore: 1 } });
      const { agent, civilians: [one, two] } = rolesOf(await playToVote(server, events, ids));

      await castVotes(server, [[agent, one], [two, one], [one, agent]]);
      const state = await getState(server);
      expect(state.lifecycleStage).toBe('complete');
      expect(match(state)).toMatchObject({ state: 'finished', winnerIds: [agent], winnerNames: [nameOf(state, agent)] });
    });

    it('lets the Game Master end the game in any phase of a round', async () => {
      const server = await startServer();
      const { ids, events } = await openLobby(server, GAME_ID);
      const phases: [string, () => Promise<unknown>][] = [
        ['reveal', () => startReveal(server, events)],
        ['submitting', async () => {
          await startReveal(server, events);
          await readyAll(server, events, ids);
        }],
        ['voting', () => playToVote(server, events, ids)],
      ];
      for (const [phase, playTo] of phases) {
        await playTo();
        expect(match(await getState(server)).state).toBe(phase);

        expect((await gameMaster(server, 'end')).status).toBe(200);
        expect(await events.waitForState((state) => roundEnded(match(state))), phase)
          .toMatchObject({ lifecycleStage: 'lobby', match: { state: 'idle' } });
      }
    });

    it('ends the game between rounds, clearing the scores, but not before the first round', async () => {
      const server = await startServer();
      const { ids, events } = await openLobby(server, GAME_ID);
      expect(await gameMaster(server, 'end')).toEqual(refusal('not_active'));
      const { agent, civilians: [one, two] } = rolesOf(await playToVote(server, events, ids));
      await castVotes(server, [[agent, one], [two, one], [one, agent]]);
      expect(await events.waitForState((state) => roundEnded(match(state))))
        .toMatchObject({ lifecycleStage: 'between-rounds', match: { state: 'idle' } });

      expect((await gameMaster(server, 'end')).status).toBe(200);
      const ended = await events.waitForState((state) => state.lifecycleStage === 'lobby');
      expect(match(ended).scores).toEqual({});
    });
  });

  describe('used words', () => {
    it('picks a secret word not used before in the session, after the game is chosen again', async () => {
      const server = await startServer();
      const { events } = await openLobby(server, GAME_ID);
      const first = await startReveal(server, events);
      await gameMaster(server, 'end');
      await waitForMatch(events, roundEnded);
      expect((await gameMaster(server, 'game', { gameId: GAME_ID })).status).toBe(200);

      expect((await startReveal(server, events)).word).not.toBe(first.word);
    });
  });

  describe('holding the game up', () => {
    it("is held up by nobody in the lobby, then by whoever has not readied, given this wave's clue, voted or guessed", async () => {
      const server = await startServer();
      const { ids, events } = await openLobby(server, GAME_ID, FOUR_PLAYERS);
      /**
       * Wait long enough to be held up, and read who holds the game up.
       * @returns The lifecycle stage and the players holding the game up.
       */
      async function heldUp() {
        await moveClock(server, HOLD_UP_MS);
        const { lifecycleStage, inactivePlayerIds } = await getState(server);
        return { lifecycleStage, inactivePlayerIds };
      }
      const sorted = (players: string[]) => [...players].sort();
      expect(await heldUp()).toEqual({ lifecycleStage: 'lobby', inactivePlayerIds: [] });

      const { agent, civilians } = rolesOf(await startReveal(server, events));
      for (const id of ids.slice(0, 2)) for (const word of ['REVEAL', 'READY']) await submitWord(server, id, word);
      expect(await heldUp()).toEqual({ lifecycleStage: 'playing', inactivePlayerIds: sorted(ids.slice(2)) });

      await readyAll(server, events, ids.slice(2));
      await giveClues(server, ids.map((id, i): [string, string] => [id, `first${i}`]));
      await giveClues(server, ids.slice(0, 3).map((id, i): [string, string] => [id, `second${i}`]));
      expect(await heldUp()).toEqual({ lifecycleStage: 'playing', inactivePlayerIds: [ids[3]] });

      await giveClues(server, [[ids[3], 'second3']]);
      await castVotes(server, [[civilians[0], agent]]);
      expect(await heldUp())
        .toEqual({ lifecycleStage: 'playing', inactivePlayerIds: sorted([agent, ...civilians.slice(1)]) });

      await castVotes(server, [...civilians.slice(1).map((id): [string, string] => [id, agent]), [agent, civilians[0]]]);
      expect(await heldUp()).toEqual({ lifecycleStage: 'playing', inactivePlayerIds: [agent] });
    });

    it('ends the round with no points when a player who has not given a clue is ejected', async () => {
      const server = await startServer();
      const { ids, events } = await openLobby(server, GAME_ID, FOUR_PLAYERS);
      const [ada, bo, cy, di] = ids;
      await startReveal(server, events);
      await readyAll(server, events, ids);
      await giveClues(server, [[ada, 'ada1'], [bo, 'bo1'], [cy, 'cy1']]);
      await moveClock(server, HOLD_UP_MS);

      expect((await gameMaster(server, 'eject', { playerId: di })).status).toBe(200);
      const state = await events.waitForState((next) => roundEnded(match(next)));
      expect(state).toMatchObject({ lifecycleStage: 'between-rounds', match: { finishReason: 'player_ejected' } });
      expect(match(state).roundPoints).toEqual({});
      expect(match(state).scores).toEqual({ [ada]: 0, [bo]: 0, [cy]: 0 });

      expect((await startReveal(server, events)).participants).toEqual([ada, bo, cy]);
    });
  });
});
