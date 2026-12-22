import { expect } from 'vitest';
import type { ServerState, StartPending } from '@lancade/shared';
import type { TestServer } from './server.js';
import { mediaType, recordReply } from './payloads.js';

/** A server's answer: its status, and its body as JSON, or as text when it isn't JSON. */
export interface Reply<T = unknown> {
  status: number;
  body: T;
}

/** The state every page receives, with the pre-round countdown the shared type doesn't name yet. */
export type State = ServerState & { pendingStart: StartPending | null };

/** What joining answers. */
export interface Joined {
  playerId: string;
  name: string;
  /** True when a round is being played, so the player waits for it to end. */
  waiting: boolean;
}

/**
 * Send a request to a server under test.
 * @param server The server.
 * @param method The HTTP method.
 * @param path The path and query, e.g. `/api/state?key=…`.
 * @param body A JSON body, if any.
 * @returns The status and body.
 */
async function send<T>(server: TestServer, method: string, path: string, body?: object): Promise<Reply<T>> {
  const response = await fetch(`${server.base}${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  return readReply<T>(method, path, response);
}

/**
 * Read a reply's body, and record its shape for the case.
 * @param method The request's method.
 * @param path The request's path and query.
 * @param response The reply.
 * @returns The status, and the body as JSON, or as text when it isn't JSON.
 */
export async function readReply<T>(method: string, path: string, response: Response): Promise<Reply<T>> {
  const text = await response.text();
  const body = mediaType(response) === 'application/json' ? JSON.parse(text) : text;
  recordReply(method, path, response, body);
  return { status: response.status, body };
}

/**
 * Send a GET.
 * @param server The server.
 * @param path The path and query.
 * @returns The status and body.
 */
export function get<T = unknown>(server: TestServer, path: string): Promise<Reply<T>> {
  return send<T>(server, 'GET', path);
}

/**
 * Send a POST, with a JSON body if one is given.
 * @param server The server.
 * @param path The path and query.
 * @param body The JSON body.
 * @returns The status and body.
 */
export function post<T = unknown>(server: TestServer, path: string, body?: object): Promise<Reply<T>> {
  return send<T>(server, 'POST', path, body);
}

/**
 * Read the state, as `GET /api/state` gives it.
 * @param server The server.
 * @param key The key to ask with; the player key by default.
 * @returns The state.
 */
export async function getState(server: TestServer, key = server.playerKey): Promise<State> {
  const reply = await get<State>(server, `/api/state?key=${key}`);
  expect(reply.status).toBe(200);
  return reply.body;
}

/**
 * Join as a player with the player key.
 * @param server The server.
 * @param name The player's name.
 * @returns The new player's ID and name, and whether they wait for the round to end.
 */
export async function join(server: TestServer, name: string): Promise<Joined> {
  const reply = await post<Joined>(server, '/api/players/join', { key: server.playerKey, name });
  expect(reply.status).toBe(200);
  return reply.body;
}

/**
 * Move the server's virtual clock forward. It answers once every timer that fell
 * due has run, with its broadcasts.
 * @param server The server.
 * @param advanceMs How far to move it, in milliseconds.
 * @returns The server's time after the move.
 */
export async function moveClock(server: TestServer, advanceMs: number): Promise<number> {
  const reply = await post<{ now: number }>(server, '/__test/clock', { advanceMs });
  expect(reply.status).toBe(200);
  return reply.body.now;
}

/**
 * Act as Game Master: `POST /api/game-master/<action>` with the Game Master key.
 * @param server The server.
 * @param action The route's last part, e.g. `start`, `category` or `eject`.
 * @param body The rest of the JSON body.
 * @returns The status and body.
 */
export function gameMaster<T = unknown>(server: TestServer, action: string, body: object = {}): Promise<Reply<T>> {
  return post<T>(server, `/api/game-master/${action}`, { key: server.gameMasterKey, ...body });
}

/**
 * Choose a game as Game Master and start its round, moving the clock through
 * the pre-round countdown of a game that has one.
 * @param server The server, whose players have joined.
 * @param gameId The game's ID, e.g. `telepathy`.
 * @param durationMs The round's length, for timed games.
 * @returns The state once the round has started.
 */
export async function startGame(server: TestServer, gameId: string, durationMs = 60_000): Promise<State> {
  expect((await gameMaster(server, 'game', { gameId })).status).toBe(200);
  expect((await gameMaster(server, 'start', { durationMs })).status).toBe(200);
  const { pendingStart } = await getState(server);
  if (pendingStart) await moveClock(server, pendingStart.startsAt - pendingStart.startedAt);
  return getState(server);
}
