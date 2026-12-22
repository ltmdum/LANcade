// Mind Match's moves through HTTP and the event stream, for its API-suite file and the medal cases,
// and exported for the 10-phone test's scripted players (LANcade#79).
import { expect } from 'vitest';
import type { FinishRoundRequest, StartRoundRequest } from '@lancade/shared';
import {
  asGame, gameMaster, getState, post, submitWord, waitForGame, type EventStream, type Reply, type StateOf, type TestServer,
} from '../../harness/index.js';

/** Mind Match's lowest target score: a pair that gives the same word in two rounds reaches it. */
const LOWEST_TARGET = 5;

/** A player's word for a round: their ID and the word. */
export type PlayerWord = [playerId: string, word: string];

/**
 * Make the chosen Mind Match a short game, as Game Master in the lobby: its lowest target score, so
 * two rounds decide it. A pair with the same word scores 3; a word nobody else gave scores nothing.
 * @param server The server, with Mind Match chosen.
 */
export async function shortenGame(server: TestServer): Promise<void> {
  expect((await gameMaster(server, 'settings', { settings: { winningScore: LOWEST_TARGET } })).status).toBe(200);
}

/**
 * Read Mind Match's state, as `GET /api/state` gives it.
 * @param server The server.
 * @returns The state.
 */
export async function mindMatchState(server: TestServer): Promise<StateOf<'mindmatch'>> {
  return asGame(await getState(server), 'mindmatch');
}

/**
 * Start the next round as Game Master, and wait for its prompt, the round's
 * random pick, to reach the event stream.
 * @param server The server.
 * @param events An open event stream.
 * @returns The round's first state.
 */
export async function startRound(server: TestServer, events: EventStream): Promise<StateOf<'mindmatch'>> {
  const { round } = await mindMatchState(server);
  const body: Omit<StartRoundRequest, 'key'> = { durationMs: 60_000 };
  expect((await gameMaster(server, 'start', body)).status).toBe(200);
  return waitForGame(events, 'mindmatch', (state) => state.round.id === round.id + 1);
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
 * Submit each player's word in turn, each accepted.
 * @param server The server.
 * @param words The players' words.
 * @returns The state after the last word.
 */
export async function submitWords(server: TestServer, words: PlayerWord[]): Promise<StateOf<'mindmatch'>> {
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
export async function playRound(server: TestServer, events: EventStream, words: PlayerWord[]): Promise<StateOf<'mindmatch'>> {
  await startRound(server, events);
  return submitWords(server, words);
}
