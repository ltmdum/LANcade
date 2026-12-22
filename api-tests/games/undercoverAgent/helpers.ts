// Helpers for Undercover Agent's API-suite file and the 10-phone test's scripted players. The
// helpers both Undercover Agent games share are in `../undercovershared/helpers.ts`.
import { expect } from 'vitest';
import type { UndercoverAgentMatchState } from '@lancade/shared';
import { submitWord, type EventStream, type TestServer } from '../../harness/index.js';
import { catchAgent, guess, readyAll, startReveal, waitForMatch } from '../undercovershared/helpers.js';

/** Undercover Agent's game ID. */
export const GAME_ID = 'undercoveragent';

/** An Undercover Agent match, for the shared helpers' type parameter. */
export type Match = UndercoverAgentMatchState;

/**
 * Give a clue for every player before one, in the turn order read from the stream: `clue0`,
 * `clue1`…, which are never the secret word.
 * @param server The server.
 * @param match The match once the clues begin.
 * @param playerId The player to stop before, or none to give every player's clue.
 */
export async function giveCluesBefore(server: TestServer, match: Match, playerId?: string): Promise<void> {
  const turnOrder = playerId ? match.turnOrder.slice(0, match.turnOrder.indexOf(playerId)) : match.turnOrder;
  for (const [i, player] of turnOrder.entries()) {
    expect((await submitWord(server, player, `clue${i}`)).status).toBe(200);
  }
}

/**
 * Give one clue for each player, in turn, and wait for the vote.
 * @param server The server.
 * @param events The stream.
 * @param match The match once the clues begin.
 * @returns The match once the vote begins.
 */
export async function giveClues(server: TestServer, events: EventStream, match: Match): Promise<Match> {
  await giveCluesBefore(server, match);
  return waitForMatch<Match>(events, (next) => next.state === 'voting');
}

/**
 * Start a round, ready every player and give the clues.
 * @param server The server, with the game chosen.
 * @param events The stream.
 * @param playerIds Every player.
 * @returns The match once the vote begins.
 */
export async function playToVote(server: TestServer, events: EventStream, playerIds: string[]): Promise<Match> {
  await startReveal(server, events);
  return giveClues(server, events, await readyAll<Match>(server, events, playerIds));
}

/**
 * Play a whole round: the civilians catch the agent, who then guesses the secret word.
 * @param server The server, with the game chosen.
 * @param events The stream.
 * @param playerIds Every player.
 * @param word The agent's guess, wrong by default.
 * @returns The match once the round has ended.
 */
export async function playRound(server: TestServer, events: EventStream, playerIds: string[], word = 'wrongguess'): Promise<Match> {
  const guessing = await catchAgent(server, events, await playToVote(server, events, playerIds));
  return guess<Match>(server, events, guessing, word);
}
