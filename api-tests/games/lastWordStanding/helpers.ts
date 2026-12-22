// Playing Last Word Standing through HTTP and the event stream, with each turn's player and letter
// read from the stream. For the API suite's cases, and exported for the 10-phone test's scripted
// players (LANcade#79).
import { expect } from 'vitest';
import type { LastWordStandingMatchState } from '@lancade/shared';
import { submitWord, vote, waitForGame, type EventStream, type TestServer } from '../../harness/index.js';

/** How many words `playTurn` has sent, so each of its words is one no one has played. */
let wordsSent = 0;

/**
 * Play the current turn: its player sends a word on the turn's letter that no one has
 * played, and every other player in the match, out or not, votes on it the same way.
 * @param server The server.
 * @param events A page's event stream, waited past the state `match` was read from.
 * @param match The match as last seen, on a turn.
 * @param decision How every voter votes.
 * @returns The match once the vote is settled.
 */
export async function playTurn(
  server: TestServer,
  events: EventStream,
  match: LastWordStandingMatchState,
  decision: 'accept' | 'reject',
): Promise<LastWordStandingMatchState> {
  const player = match.currentPlayerId!;
  const word = `${match.currentLetter}ord${wordsSent++}`;
  expect((await submitWord(server, player, word)).status).toBe(200);
  for (const voter of match.order.filter((id) => id !== player)) expect((await vote(server, voter, decision)).status).toBe(200);
  return (await waitForGame(events, 'lastwordstanding', ({ match }) => match.lastOutcome?.word === word)).match;
}

/**
 * Vote the current player out: their word and their last-chance word are both rejected.
 * @param server The server.
 * @param events A page's event stream, waited past the state `match` was read from.
 * @param match The match as last seen, on a turn that isn't a last chance.
 * @returns The match once the player is out.
 */
export async function voteOut(
  server: TestServer,
  events: EventStream,
  match: LastWordStandingMatchState,
): Promise<LastWordStandingMatchState> {
  return playTurn(server, events, await playTurn(server, events, match, 'reject'), 'reject');
}
