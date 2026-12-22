// Telepathy's moves through HTTP and the event stream, with each level's hands read from the stream
// or the state. For its API-suite file and the other files that play Telepathy, and exported for the
// 10-phone test's scripted players (LANcade#79).
import { expect } from 'vitest';
import type {
  ErrorResponse, GameActionRequest, GameSettingsRequest, OkResponse, Refusal, TelepathyGameState,
} from '@lancade/shared';
import {
  asGame, gameMaster, getState, post, waitForGame, type EventStream, type Reply, type StateOf, type TestServer,
} from '../../harness/index.js';

/** What the game answers a move or a setting with: OK, or its refusal. */
export type MoveReply = Reply<OkResponse | Refusal | ErrorResponse>;

/** A card in a player's hand. */
export interface HeldCard {
  card: number;
  playerId: string;
}

/**
 * Wait on the stream for a level to be dealt: its random pick is each player's hand.
 * @param events An open event stream, waited past the previous level.
 * @returns The level's first state.
 */
export function waitForLevel(events: EventStream): Promise<StateOf<'telepathy'>> {
  return waitForGame(events, 'telepathy', ({ telepathy }) => telepathy.phase === 'playing' && telepathy.totalPlaced === 0);
}

/**
 * Read the level, as `GET /api/state` gives it.
 * @param server The server, with Telepathy chosen.
 * @returns The level.
 */
export async function levelOf(server: TestServer): Promise<TelepathyGameState> {
  return asGame(await getState(server), 'telepathy').telepathy;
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
 * Who loses the level by placing their lowest card: a player who doesn't hold the lowest card in play.
 * @param telepathy A level being played.
 * @returns The player.
 */
export function losingPlacer(telepathy: TelepathyGameState): string {
  const [lowest, ...rest] = cardsInPlay(telepathy);
  return rest.find((held) => held.playerId !== lowest.playerId)!.playerId;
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
): Promise<StateOf<'telepathy'>> {
  expect((await placeCard(server, losingPlacer(telepathy))).body).toMatchObject({ reason: 'round_lost' });
  return waitForGame(events, 'telepathy', (state) => state.telepathy.phase === 'lost');
}

/**
 * Place every card in play, lowest first, each taken.
 * @param server The server.
 * @param telepathy The level being played.
 */
export async function placeEveryCard(server: TestServer, telepathy: TelepathyGameState): Promise<void> {
  for (const { playerId } of cardsInPlay(telepathy)) expect((await placeCard(server, playerId)).status).toBe(200);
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
): Promise<StateOf<'telepathy'>> {
  await placeEveryCard(server, telepathy);
  return waitForGame(events, 'telepathy', (state) => state.telepathy.phase === 'round_complete' || state.telepathy.phase === 'won');
}
