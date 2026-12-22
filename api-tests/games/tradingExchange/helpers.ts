// Playing Trading Exchange through HTTP and the event stream, with the dealt cards read from the
// state. For the API suite's cases, and exported for the 10-phone test's scripted players (LANcade#79).
import { expect } from 'vitest';
import type {
  ErrorResponse, GameActionRequest, GameSettingsRequest, OkResponse, Refusal, StartRoundRequest, TradingExchangeMatchState,
} from '@lancade/shared';
import {
  asGame, gameMaster, getState, post, waitForGame, type EventStream, type Reply, type TestServer,
} from '../../harness/index.js';

/** A player's orders: their ID, the most they pay for a contract and the least they sell one for. */
export type PlayerOrders = [playerId: string, bid: number, offer: number];

/**
 * Read the exchange, as `GET /api/state` gives it.
 * @param server The server, with Trading Exchange chosen.
 * @returns The exchange.
 */
export async function exchangeState(server: TestServer): Promise<TradingExchangeMatchState> {
  return asGame(await getState(server), 'tradingexchange').exchange;
}

/**
 * Change the game's settings as Game Master, between games.
 * @param server The server, with Trading Exchange chosen.
 * @param settings The settings to change: `cardsPerPlayer`, and `autoSubmitMs`.
 * @returns The reply.
 */
export function changeSettings(
  server: TestServer, settings: GameSettingsRequest['settings'],
): Promise<Reply<OkResponse | Refusal | ErrorResponse>> {
  const body: Omit<GameSettingsRequest, 'key'> = { settings };
  return gameMaster(server, 'settings', body);
}

/**
 * Start the game as Game Master, and wait for the dealt cards, its random pick, to reach
 * the event stream.
 * @param server The server, with Trading Exchange chosen and its players joined.
 * @param events A page's event stream, waited past any earlier auction.
 * @param durationMs How long each trading round lasts without a trade.
 * @returns The exchange as the auction opens.
 */
export async function startExchange(
  server: TestServer, events: EventStream, durationMs: number,
): Promise<TradingExchangeMatchState> {
  const body: Omit<StartRoundRequest, 'key'> = { durationMs };
  expect((await gameMaster(server, 'start', body)).status).toBe(200);
  return (await waitForGame(events, 'tradingexchange', ({ exchange }) => exchange.state === 'auction')).exchange;
}

/**
 * Send a player's orders, replacing any they have: in the auction, or to trade.
 * @param server The server.
 * @param playerId The player.
 * @param bid The most they pay.
 * @param offer The least they sell for.
 * @returns The reply.
 */
export function submitOrders(
  server: TestServer, playerId: string, bid: number, offer: number,
): Promise<Reply<OkResponse | Refusal | ErrorResponse>> {
  const body: GameActionRequest = { key: server.playerKey, playerId, action: { type: 'submit_orders', bid, offer } };
  return post(server, '/api/round/action', body);
}

/**
 * Send every player's auction orders, then wait for trading to open.
 * @param server The server, in the auction.
 * @param events A page's event stream.
 * @param orders Each player's orders.
 * @returns The exchange as the first trading round opens.
 */
export async function sendAuctionOrders(
  server: TestServer, events: EventStream, orders: PlayerOrders[],
): Promise<TradingExchangeMatchState> {
  for (const [playerId, bid, offer] of orders) expect((await submitOrders(server, playerId, bid, offer)).status).toBe(200);
  return (await waitForGame(events, 'tradingexchange', ({ exchange }) => exchange.state === 'trading')).exchange;
}

/**
 * The sum of every dealt card's value: what each contract settles at.
 * @param exchange The exchange, with its cards dealt.
 * @returns The total.
 */
export function cardTotal(exchange: TradingExchangeMatchState): number {
  return Object.values(exchange.playerCards).flat().reduce((total, card) => total + card.value, 0);
}
