// Playing a Category Clash game (Multicat, Quick Fire, Nine Dash) through HTTP and the event stream,
// with the round's letter, categories or tiles read from the stream. The API suite's cases and the
// 10-phone test's scripted players use these.
import { expect } from 'vitest';
import type {
  CategoryClashRoundState, CategoryClashState, ErrorResponse, FinishRoundRequest, OkResponse, Refusal, ServerState,
  SubmitVotesRequest,
} from '@lancade/shared';
import {
  gameMaster, joinAll, openEvents, post, submitWord, type EventStream, type Reply, type TestServer,
} from '../../harness/index.js';

/** The Category Clash games, by ID. */
const CATEGORY_CLASH_GAMES = ['multicat', 'quickfire', 'ninedash'];

/** The state while a Category Clash game is the game. */
export type CategoryClashServerState = ServerState & CategoryClashState;

/** A word a player gives: their ID, the word, and in Multicat its category (the round's first by default). */
export type PlayerWord = [playerId: string, word: string, category?: string];

/** Players joined to a game, and a player page watching. */
export interface Lobby {
  /** The players' IDs, in the order they joined. */
  ids: string[];
  /** A player page's event stream. */
  events: EventStream;
}

/**
 * Choose a game as Game Master, join players to it and open a player page.
 * @param server The server.
 * @param gameId The game: `multicat`, `quickfire` or `ninedash`.
 * @param names The players' names, in the order they join.
 * @returns The players and the page.
 */
export async function openLobby(server: TestServer, gameId: string, names: string[]): Promise<Lobby> {
  expect((await gameMaster(server, 'game', { gameId })).status).toBe(200);
  return { ids: await joinAll(server, names), events: await openEvents(server) };
}

/**
 * The round in a state of a Category Clash game.
 * @param state A state while a Category Clash game is the game.
 * @returns Its round.
 */
export function roundOf(state: ServerState): CategoryClashRoundState {
  return (state as CategoryClashServerState).round;
}

/**
 * Wait for a Category Clash round to reach a state, on a page's event stream.
 * @param events The stream.
 * @param match Whether the round is in the state to wait for.
 * @param timeoutMs How long to wait: past the pre-round countdown when waiting on real time for a round to begin.
 * @returns The round in that state.
 */
export async function waitForRound(
  events: EventStream,
  match: (round: CategoryClashRoundState) => boolean,
  timeoutMs?: number,
): Promise<CategoryClashRoundState> {
  const state = await events.waitForState((next) => CATEGORY_CLASH_GAMES.includes(next.game.id) && match(roundOf(next)), timeoutMs);
  return roundOf(state);
}

/**
 * Say a player has finished giving words. The vote begins once every player has.
 * @param server The server.
 * @param playerId The player.
 * @param roundId The round.
 * @returns The reply.
 */
export function finishRound(
  server: TestServer,
  playerId: string,
  roundId: number,
): Promise<Reply<OkResponse | Refusal | ErrorResponse>> {
  const body: FinishRoundRequest = { key: server.playerKey, playerId, roundId };
  return post(server, '/api/round/finish', body);
}

/**
 * Vote out other players' words. The results come once every player who gave a word has voted.
 * @param server The server.
 * @param playerId The voter.
 * @param downvotedWordIds The IDs of the words voted out, from the round's anonymous words.
 * @returns The reply.
 */
export function voteOut(server: TestServer, playerId: string, downvotedWordIds: string[] = []): Promise<Reply<OkResponse | Refusal>> {
  const body: SubmitVotesRequest = { key: server.playerKey, playerId, downvotedWordIds };
  return post(server, '/api/round/votes', body);
}

/**
 * Give each word in turn, each accepted.
 * @param server The server.
 * @param words The words, in the order given.
 */
export async function giveWords(server: TestServer, words: PlayerWord[]): Promise<void> {
  for (const [playerId, word, category] of words) {
    expect((await submitWord(server, playerId, word, category)).status).toBe(200);
  }
}

/**
 * Have every player finish giving words, which ends the round's play.
 * @param server The server.
 * @param playerIds Every player in the round.
 * @param roundId The round.
 */
export async function finishAll(server: TestServer, playerIds: string[], roundId: number): Promise<void> {
  for (const playerId of playerIds) expect((await finishRound(server, playerId, roundId)).status).toBe(200);
}

/**
 * Give each word in turn, have every player finish, and wait for the vote.
 * @param server The server.
 * @param events A page's event stream, waited past the round's start.
 * @param round The round, active.
 * @param playerIds Every player in the round.
 * @param words The words, in the order given, each accepted.
 * @returns The round once the vote begins.
 */
export async function playToVote(
  server: TestServer,
  events: EventStream,
  round: CategoryClashRoundState,
  playerIds: string[],
  words: PlayerWord[] = [],
): Promise<CategoryClashRoundState> {
  await giveWords(server, words);
  await finishAll(server, playerIds, round.id);
  return waitForRound(events, (next) => next.state === 'voting');
}

/**
 * Play a round once it has begun: give each word, have every player finish, have every
 * player with a word in the round vote none out, and wait for the results.
 * @param server The server.
 * @param events A page's event stream, waited past the round's start.
 * @param round The round, active.
 * @param playerIds Every player in the round.
 * @param words The words, in the order given, each accepted.
 * @returns The round with its results.
 */
export async function playRound(
  server: TestServer,
  events: EventStream,
  round: CategoryClashRoundState,
  playerIds: string[],
  words: PlayerWord[] = [],
): Promise<CategoryClashRoundState> {
  const { wordsByPlayer } = await playToVote(server, events, round, playerIds, words);
  for (const { playerId } of wordsByPlayer) expect((await voteOut(server, playerId)).status).toBe(200);
  return waitForRound(events, (next) => next.state === 'results');
}
