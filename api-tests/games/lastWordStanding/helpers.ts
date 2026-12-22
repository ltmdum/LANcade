// Playing Last Word Standing through HTTP and the event stream, with each turn's player
// and letter read from the stream. The API suite's cases and the 10-phone test's scripted
// players use these.
import { expect } from 'vitest';
import type { LastWordStandingMatchState, LastWordStandingState, ServerState } from '@lancade/shared';
import { submitWord, vote, type EventStream, type TestServer } from '../../harness/index.js';

/** How many words `playTurn` has sent, so each of its words is one no one has played. */
let wordsSent = 0;

/**
 * The match in a state of Last Word Standing.
 * @param state A state while Last Word Standing is the game.
 * @returns Its match.
 */
export function matchIn(state: ServerState): LastWordStandingMatchState {
  return (state as LastWordStandingState).match;
}

/**
 * Wait for the match to reach a state, on a page's event stream.
 * @param events The stream.
 * @param match Whether the match is in the state to wait for.
 * @returns The match in that state.
 */
export async function waitForMatch(
  events: EventStream,
  match: (match: LastWordStandingMatchState) => boolean,
): Promise<LastWordStandingMatchState> {
  return matchIn(await events.waitForState((state) => state.game.id === 'lastwordstanding' && match(matchIn(state))));
}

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
  return waitForMatch(events, (next) => next.lastOutcome?.word === word);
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
