// Telepathy's moves through HTTP and the event stream, with each level's hands read from the
// stream, shared by its API-suite file and the 10-phone test's scripted players.
import { expect } from 'vitest';
import type {
  ErrorResponse, GameActionRequest, GameSettingsRequest, OkResponse, Refusal, ServerState, TelepathyGameState, TelepathyState,
} from '@lancade/shared';
import { gameMaster, post, type EventStream, type Reply, type TestServer } from '../../harness/index.js';
import { joinAll } from '../../plugins/waiting-players-helpers.js';

/** The state while Telepathy is the game. */
export type TelepathyServerState = ServerState & TelepathyState;

/** What the game answers a move or a setting with: OK, or its refusal. */
export type MoveReply = Reply<OkResponse | Refusal | ErrorResponse>;

/** A card in a player's hand. */
export interface HeldCard {
  card: number;
  playerId: string;
}

/**
 * Choose Telepathy as Game Master, then join players to it.
 * @param server The server.
 * @param names The players' names, in the order they join.
 * @returns Their IDs, in the same order.
 */
export async function joinTelepathy(server: TestServer, names: string[]): Promise<string[]> {
  expect((await gameMaster(server, 'game', { gameId: 'telepathy' })).status).toBe(200);
  return joinAll(server, names);
}

/**
 * Wait on the stream for a Telepathy state that matches.
 * @param events An open event stream.
 * @param match Whether a state is the one to wait for.
 * @returns The matching state.
 */
export async function waitForTelepathy(
  events: EventStream,
  match: (state: TelepathyServerState) => boolean,
): Promise<TelepathyServerState> {
  const state = await events.waitForState((next) => next.game.id === 'telepathy' && match(next as TelepathyServerState));
  return state as TelepathyServerState;
}

/**
 * Wait on the stream for a level to be dealt: its random pick is each player's hand.
 * @param events An open event stream, waited past the previous level.
 * @returns The level's first state.
 */
export function waitForLevel(events: EventStream): Promise<TelepathyServerState> {
  return waitForTelepathy(events, ({ telepathy }) => telepathy.phase === 'playing' && telepathy.totalPlaced === 0);
}

/**
 * Every card still in play, in the order they must be placed.
 * @param telepathy A level being played, as the stream last showed it.
 * @returns Each card with who holds it, lowest first.
 */
export function cardsInPlay(telepathy: TelepathyGameState): HeldCard[] {
  return Object.entries(telepathy.hands ?? {})
    .flatMap(([playerId, hand]) => hand.map((card) => ({ card, playerId })))
    .sort((a, b) => a.card - b.card);
}

/**
 * Set the level the game starts at, as Game Master in the lobby.
 * @param server The server.
 * @param level The starting level.
 * @returns The reply.
 */
export function setStartingLevel(server: TestServer, level: number): Promise<MoveReply> {
  const body: Omit<GameSettingsRequest, 'key'> = { settings: { startingRound: level } };
  return gameMaster(server, 'settings', body);
}

/**
 * Send one of Telepathy's actions for a player.
 * @param server The server.
 * @param playerId The player.
 * @param type The action.
 * @returns The reply.
 */
function act(server: TestServer, playerId: string, type: 'place' | 'progress'): Promise<MoveReply> {
  const body: GameActionRequest = { key: server.playerKey, playerId, action: { type } };
  return post(server, '/api/round/action', body);
}

/**
 * Place a player's lowest card, as their page does.
 * @param server The server.
 * @param playerId The player.
 * @returns The reply.
 */
export function placeCard(server: TestServer, playerId: string): Promise<MoveReply> {
  return act(server, playerId, 'place');
}

/**
 * Deal the next level once one is over: one level up after it is complete, one down
 * after it is lost.
 * @param server The server.
 * @param playerId The player who moves the game on.
 * @returns The reply.
 */
export function dealNextLevel(server: TestServer, playerId: string): Promise<MoveReply> {
  return act(server, playerId, 'progress');
}

/**
 * Lose the level being played: a player who doesn't hold the lowest card in play
 * places theirs.
 * @param server The server.
 * @param events An open event stream, waited past the state `telepathy` was read from.
 * @param telepathy The level as the stream last showed it.
 * @returns The state once the level is lost.
 */
export async function loseLevel(
  server: TestServer,
  events: EventStream,
  telepathy: TelepathyGameState,
): Promise<TelepathyServerState> {
  const [lowest, ...rest] = cardsInPlay(telepathy);
  const placer = rest.find((held) => held.playerId !== lowest.playerId)!;
  expect((await placeCard(server, placer.playerId)).body).toMatchObject({ reason: 'round_lost' });
  return waitForTelepathy(events, (state) => state.telepathy.phase === 'lost');
}

/**
 * Win the level being played: place every card in play, lowest first.
 * @param server The server.
 * @param events An open event stream, waited past the state `telepathy` was read from.
 * @param telepathy The level as the stream last showed it.
 * @returns The state once the level is complete, or the game won.
 */
export async function winLevel(
  server: TestServer,
  events: EventStream,
  telepathy: TelepathyGameState,
): Promise<TelepathyServerState> {
  for (const { playerId } of cardsInPlay(telepathy)) expect((await placeCard(server, playerId)).status).toBe(200);
  return waitForTelepathy(events, (state) => state.telepathy.phase === 'round_complete' || state.telepathy.phase === 'won');
}
