// Playing Alphabet Race through HTTP and the event stream, with the letters read from the
// stream. The API suite's cases and the 10-phone test's scripted players use these.
import { expect } from 'vitest';
import type { AlphabetRaceMatchState, AlphabetRaceState, ServerState } from '@lancade/shared';
import { submitWord, vote, type EventStream, type TestServer } from '../../harness/index.js';

/**
 * The race in a state of Alphabet Race.
 * @param state A state while Alphabet Race is the game.
 * @returns Its race.
 */
export function raceIn(state: ServerState): AlphabetRaceMatchState {
  return (state as AlphabetRaceState).match;
}

/**
 * Wait for the race to reach a state, on a page's event stream.
 * @param events The stream.
 * @param match Whether the race is in the state to wait for.
 * @returns The race in that state.
 */
export async function waitForRace(
  events: EventStream,
  match: (race: AlphabetRaceMatchState) => boolean,
): Promise<AlphabetRaceMatchState> {
  return raceIn(await events.waitForState((state) => state.game.id === 'alphabetrace' && match(raceIn(state))));
}

/**
 * Take the current letter: the submitter sends a word that starts with it, and every voter
 * accepts the word.
 * @param server The server.
 * @param events A page's event stream, waited past the state `race` was read from.
 * @param race The race as last seen, racing.
 * @param submitter The player who takes the letter.
 * @param voters Every other player in the race.
 * @returns The race once the letter is scored: on the next letter, or finished.
 */
export async function takeLetter(
  server: TestServer,
  events: EventStream,
  race: AlphabetRaceMatchState,
  submitter: string,
  voters: string[],
): Promise<AlphabetRaceMatchState> {
  expect((await submitWord(server, submitter, `${race.currentLetter}ord`)).status).toBe(200);
  for (const voter of voters) expect((await vote(server, voter, 'accept')).status).toBe(200);
  return waitForRace(events, (next) => next.completedCount > race.completedCount);
}
