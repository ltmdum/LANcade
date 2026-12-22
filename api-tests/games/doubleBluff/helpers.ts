// Helpers for Double Bluff's API-suite file and the 10-phone test's scripted players. The helpers
// both Undercover Agent games share are in `../undercovershared/helpers.ts`.
import { expect } from 'vitest';
import type { DoubleBluffMatchState } from '@lancade/shared';
import { submitWord, type EventStream, type TestServer } from '../../harness/index.js';
import { catchAgent, guess, readyAll, startReveal, waitForMatch } from '../undercovershared/helpers.js';

/** Double Bluff's game ID. */
export const GAME_ID = 'doublebluff';

/** A Double Bluff match, for the shared helpers' type parameter. */
export type Match = DoubleBluffMatchState;

/**
 * Give clues, in order. A clue with a digit is never the secret word, which is always a plain word.
 * @param server The server, in a clue wave.
 * @param clues Each player and their clue.
 */
export async function giveClues(server: TestServer, clues: [playerId: string, clue: string][]): Promise<void> {
  for (const [id, clue] of clues) expect((await submitWord(server, id, clue)).status, clue).toBe(200);
}

/**
 * Start a round, ready every player and give both waves of clues (`clue1-0`, `clue2-0`…).
 * @param server The server, with the game chosen.
 * @param events The stream.
 * @param playerIds Every player.
 * @returns The match once the vote begins, with each player's shown clue.
 */
export async function playToVote(server: TestServer, events: EventStream, playerIds: string[]): Promise<Match> {
  await startReveal(server, events);
  await readyAll(server, events, playerIds);
  for (const wave of [1, 2]) await giveClues(server, playerIds.map((id, i): [string, string] => [id, `clue${wave}-${i}`]));
  return waitForMatch<Match>(events, (match) => match.state === 'voting');
}

/**
 * Play a whole round: the civilians catch the agent, who then guesses the secret word.
 * @param server The server, with the game chosen.
 * @param events The stream.
 * @param playerIds Every player.
 * @param word The agent's guess, wrong by default.
 * @returns The match once the round has ended.
 */
export async function playRound(server: TestServer, events: EventStream, playerIds: string[], word = 'wrong1'): Promise<Match> {
  const guessing = await catchAgent(server, events, await playToVote(server, events, playerIds));
  return guess<Match>(server, events, guessing, word);
}
