// Helpers for both Undercover Agent games (Undercover Agent and Double Bluff), shared by their
// API-suite files and the 10-phone test's scripted players. They act only through HTTP, and read
// every random pick (such as the secret word and the agent) from the event stream.
import { expect } from 'vitest';
import type { DoubleBluffState, OkResponse, Refusal, ServerState, SubmitVotesRequest, UndercoverAgentState } from '@lancade/shared';
import {
  gameMaster, join, openEvents, post, submitWord, type EventStream, type Reply, type TestServer,
} from '../../harness/index.js';

/** A match of either game. The helpers read only the parts both games share. */
export type UndercoverMatch = (UndercoverAgentState | DoubleBluffState)['match'];

/** Three players, the fewest either game takes. */
export const THREE_PLAYERS = ['Ada', 'Bo', 'Cy'];

/**
 * The match in a state of either game, as the game's own match type when one is given.
 * @param state A state, sent while either game is chosen.
 * @returns Its match.
 */
export function matchOf<M extends UndercoverMatch = UndercoverMatch>(state: ServerState): M {
  return (state as UndercoverAgentState | DoubleBluffState).match as M;
}

/**
 * Vote for who a player thinks the agent is, as their page does. (The harness's `vote` sends an
 * accept or reject decision instead.)
 * @param server The server.
 * @param playerId The voter.
 * @param targetPlayerId Who they vote for.
 * @returns The status and body.
 */
export function voteFor(server: TestServer, playerId: string, targetPlayerId: string): Promise<Reply<OkResponse | Refusal>> {
  const body: SubmitVotesRequest = { key: server.playerKey, playerId, votes: { targetPlayerId } };
  return post(server, '/api/round/votes', body);
}

/**
 * Choose the game as Game Master, join players to its lobby, and open a player's event stream.
 * @param server The server.
 * @param gameId `undercoveragent` or `doublebluff`.
 * @param names The players' names.
 * @returns The players' IDs, in the order of their names, and the stream.
 */
export async function openLobby(
  server: TestServer,
  gameId: string,
  names = THREE_PLAYERS,
): Promise<{ ids: string[]; events: EventStream }> {
  expect((await gameMaster(server, 'game', { gameId })).status).toBe(200);
  const ids: string[] = [];
  for (const name of names) ids.push((await join(server, name)).playerId);
  return { ids, events: await openEvents(server) };
}

/**
 * Wait on the stream for a state whose match matches.
 * @param events A stream opened once the game was chosen.
 * @param match Whether a match is the one to wait for.
 * @returns The matching match.
 */
export async function waitForMatch<M extends UndercoverMatch = UndercoverMatch>(
  events: EventStream,
  match: (match: M) => boolean,
): Promise<M> {
  return matchOf<M>(await events.waitForState((state) => match(matchOf<M>(state))));
}

/**
 * Start a round as Game Master and wait for its reveal on the stream, reading its picks there,
 * with no clock move (the harness's `startRound` reads the state, and moves the clock through a
 * countdown). Wait for the end of any round before, so the stream has moved past it.
 * @param server The server, with the game chosen.
 * @param events The stream.
 * @returns The match in the reveal, with its secret word and agent.
 */
export async function startReveal<M extends UndercoverMatch = UndercoverMatch>(
  server: TestServer,
  events: EventStream,
): Promise<M> {
  expect((await gameMaster(server, 'start', { durationMs: 60_000 })).status).toBe(200);
  return waitForMatch<M>(events, (match) => match.state === 'reveal');
}

/**
 * Reveal each player's role and then ready them, one player after another, and wait for the
 * clues, whose picks (such as the turn order) are read from the stream.
 * @param server The server.
 * @param events The stream.
 * @param playerIds Every player in the round.
 * @returns The match once the clues begin.
 */
export async function readyAll<M extends UndercoverMatch = UndercoverMatch>(
  server: TestServer,
  events: EventStream,
  playerIds: string[],
): Promise<M> {
  for (const playerId of playerIds) {
    expect((await submitWord(server, playerId, 'REVEAL')).status).toBe(200);
    expect((await submitWord(server, playerId, 'READY')).status).toBe(200);
  }
  return waitForMatch<M>(events, (match) => match.state === 'submitting');
}

/**
 * The agent and the civilians of a match.
 * @param match A match in a round.
 * @returns The agent, and the other players in the order they joined.
 */
export function rolesOf(match: UndercoverMatch): { agent: string; civilians: string[] } {
  const agent = match.undercoverPlayerId!;
  return { agent, civilians: match.participants.filter((id) => id !== agent) };
}

/**
 * Cast votes, one after another.
 * @param server The server.
 * @param ballots Each voter and who they vote for.
 */
export async function castVotes(server: TestServer, ballots: [voter: string, target: string][]): Promise<void> {
  for (const [voter, target] of ballots) expect((await voteFor(server, voter, target)).status).toBe(200);
}

/**
 * Vote the agent out: every civilian votes for them, and they vote for the first civilian.
 * @param server The server.
 * @param events The stream.
 * @param match The match in the vote.
 * @returns The match once the agent is guessing.
 */
export async function catchAgent<M extends UndercoverMatch = UndercoverMatch>(
  server: TestServer,
  events: EventStream,
  match: UndercoverMatch,
): Promise<M> {
  const { agent, civilians } = rolesOf(match);
  await castVotes(server, [...civilians.map((civilian): [string, string] => [civilian, agent]), [agent, civilians[0]]]);
  return waitForMatch<M>(events, (next) => next.state === 'guessing');
}

/**
 * Whether a match's round has ended, between rounds or with the game won.
 * @param match A match.
 * @returns True once the round has ended.
 */
export function roundEnded(match: UndercoverMatch): boolean {
  return match.state === 'idle' || match.state === 'finished';
}

/**
 * Make the agent's guess at the secret word, and wait for the round to end.
 * @param server The server.
 * @param events The stream.
 * @param match The match while the agent guesses.
 * @param word The guess.
 * @returns The match once the round has ended.
 */
export async function guess<M extends UndercoverMatch = UndercoverMatch>(
  server: TestServer,
  events: EventStream,
  match: UndercoverMatch,
  word: string,
): Promise<M> {
  expect((await submitWord(server, match.undercoverPlayerId!, word)).status).toBe(200);
  return waitForMatch<M>(events, roundEnded);
}
