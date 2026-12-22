// Mind Match's moves through HTTP and the event stream, shared by its API-suite file and
// the 10-phone test's scripted players.
import { expect } from 'vitest';
import type {
  FinishRoundRequest, MindMatchState, ServerState, StartRoundRequest, SubmitVotesRequest, SubmitWordRequest,
} from '@lancade/shared';
import { gameMaster, getState, join, post, type EventStream, type Reply, type TestServer } from '../../harness/index.js';

/** The state while Mind Match is the game. */
export type MindMatchServerState = ServerState & MindMatchState;

/** A player's word for a round: their ID and the word. */
export type PlayerWord = [playerId: string, word: string];

/**
 * Choose Mind Match as Game Master, then join players to it.
 * @param server The server.
 * @param names The players' names, in the order they join.
 * @returns Their IDs, in the same order.
 */
export async function joinMindMatch(server: TestServer, names: string[]): Promise<string[]> {
  expect((await gameMaster(server, 'game', { gameId: 'mindmatch' })).status).toBe(200);
  const ids: string[] = [];
  for (const name of names) ids.push((await join(server, name)).playerId);
  return ids;
}

/**
 * Read Mind Match's state, as `GET /api/state` gives it.
 * @param server The server.
 * @returns The state.
 */
export async function mindMatchState(server: TestServer): Promise<MindMatchServerState> {
  return (await getState(server)) as MindMatchServerState;
}

/**
 * Start the next round as Game Master, and wait for its prompt, the round's
 * random pick, to reach the event stream.
 * @param server The server.
 * @param events An open event stream.
 * @returns The round's first state.
 */
export async function startRound(server: TestServer, events: EventStream): Promise<MindMatchServerState> {
  const { round } = await mindMatchState(server);
  const body: Omit<StartRoundRequest, 'key'> = { durationMs: 60_000 };
  expect((await gameMaster(server, 'start', body)).status).toBe(200);
  const next = await events.waitForState((state) => (state as MindMatchServerState).round.id === round.id + 1);
  return next as MindMatchServerState;
}

/**
 * Send a player's word: their answer while words are submitted, or the word they
 * claim while claims are made.
 * @param server The server.
 * @param playerId The player.
 * @param word The word.
 * @returns The reply.
 */
export function submitWord(server: TestServer, playerId: string, word: string): Promise<Reply> {
  const body: SubmitWordRequest = { key: server.playerKey, playerId, word };
  return post(server, '/api/round/submit', body);
}

/**
 * Finish a round's step for a player: skip their claim, or show the round's
 * scores once its claims are settled.
 * @param server The server.
 * @param playerId The player.
 * @param roundId The round.
 * @returns The reply.
 */
export function finishRound(server: TestServer, playerId: string, roundId: number): Promise<Reply> {
  const body: FinishRoundRequest = { key: server.playerKey, playerId, roundId };
  return post(server, '/api/round/finish', body);
}

/**
 * Vote on the claim being voted on.
 * @param server The server.
 * @param playerId The voter.
 * @param decision Whether the two words should count as one.
 * @returns The reply.
 */
export function vote(server: TestServer, playerId: string, decision: 'accept' | 'reject'): Promise<Reply> {
  const body: SubmitVotesRequest = { key: server.playerKey, playerId, decision };
  return post(server, '/api/round/votes', body);
}

/**
 * Submit each player's word in turn, each accepted.
 * @param server The server.
 * @param words The players' words.
 * @returns The state after the last word.
 */
export async function submitWords(server: TestServer, words: PlayerWord[]): Promise<MindMatchServerState> {
  for (const [playerId, word] of words) expect((await submitWord(server, playerId, word)).status).toBe(200);
  return mindMatchState(server);
}

/**
 * Play a round: start it, wait for its prompt on the event stream, then submit
 * each player's word in turn.
 * @param server The server.
 * @param events An open event stream.
 * @param words The players' words.
 * @returns The state after the last word.
 */
export async function playRound(server: TestServer, events: EventStream, words: PlayerWord[]): Promise<MindMatchServerState> {
  await startRound(server, events);
  return submitWords(server, words);
}
