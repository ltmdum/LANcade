// Playing Alphabet Race through HTTP and the event stream, with the letters read from the
// stream. For the API suite's cases, and exported for the 10-phone test's scripted players (LANcade#79).
import { expect } from 'vitest';
import type { AlphabetRaceMatchState } from '@lancade/shared';
import { submitWord, vote, waitForGame, type EventStream, type TestServer } from '../../harness/index.js';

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
  return (await waitForGame(events, 'alphabetrace', ({ match }) => match.completedCount > race.completedCount)).match;
}
