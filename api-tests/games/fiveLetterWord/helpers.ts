// Playing 5 Letter Word through HTTP and the event stream. The secret word stays hidden
// until the round ends, so a round is played out with guesses chosen without it. The API
// suite's cases and the 10-phone test's scripted players use these.
import { expect } from 'vitest';
import type {
  FiveLetterWordMatchState, FiveLetterWordState, GuessResult, ServerState, SubmitWordResponse,
} from '@lancade/shared';
import { submitWord, type EventStream, type TestServer } from '../../harness/index.js';

/**
 * The round in a state of 5 Letter Word.
 * @param state A state while 5 Letter Word is the game.
 * @returns Its round.
 */
export function matchIn(state: ServerState): FiveLetterWordMatchState {
  return (state as FiveLetterWordState).match;
}

/**
 * Wait for the round to reach a state, on a page's event stream.
 * @param events The stream.
 * @param match Whether the round is in the state to wait for.
 * @returns The round in that state.
 */
export async function waitForMatch(
  events: EventStream,
  match: (round: FiveLetterWordMatchState) => boolean,
): Promise<FiveLetterWordMatchState> {
  return matchIn(await events.waitForState((state) => state.game.id === 'fiveletterword' && match(matchIn(state))));
}

/**
 * Guess words in turn as one player, each accepted, until one solves the round.
 * @param server The server.
 * @param playerId The player.
 * @param words The guesses, at most the six a player has.
 * @returns How each guess sent scored.
 */
export async function guessWords(server: TestServer, playerId: string, words: string[]): Promise<GuessResult[]> {
  const results: GuessResult[] = [];
  for (const word of words) {
    const reply = await submitWord(server, playerId, word);
    expect(reply.status).toBe(200);
    const { result } = reply.body as SubmitWordResponse;
    results.push(result!);
    if (result!.correctCount === 5) break;
  }
  return results;
}

/**
 * Play the round out: each player still guessing guesses six words in turn, or until
 * they solve it. Once nobody is left guessing, the round ends.
 * @param server The server.
 * @param events A page's event stream.
 * @param playerIds Every player in the round still guessing.
 * @param words Six guesses, each in the server's word list.
 * @returns The round once it has ended, with its word.
 */
export async function playOut(
  server: TestServer,
  events: EventStream,
  playerIds: string[],
  words: string[],
): Promise<FiveLetterWordMatchState> {
  for (const playerId of playerIds) await guessWords(server, playerId, words);
  return waitForMatch(events, (round) => round.state === 'finished');
}
