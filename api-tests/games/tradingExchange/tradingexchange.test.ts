import { describe, it, expect } from 'vitest';
import type { TradingExchangeMatchState, TradingExchangeState } from '@lancade/shared';
import {
  gameMaster, getState, join, joinAll, moveClock, openEvents, post, startRound, startServer, type EventStream, type TestServer,
} from '../../harness/index.js';
import { eject, INACTIVE_AFTER_MS } from '../../plugins/waiting-players-helpers.js';
import {
  cardTotal, changeSettings, exchangeIn, exchangeState, sendAuctionOrders, startExchange, submitOrders,
} from './helpers.js';

/** How long a trading round lasts without a trade: the duration the Game Master starts the game with. */
const ROUND_MS = 5_000;

/** A game in its auction. */
interface Auction {
  /** The players' IDs, in the order they joined. */
  ids: string[];
  /** A player page watching the game, waited past the state the auction opened with. */
  events: EventStream;
  /** The exchange as the auction opened. */
  exchange: TradingExchangeMatchState;
}

/**
 * Players join, the Game Master deals them each some cards, and a player page watches the auction open.
 * @param server The server.
 * @param names The players' names.
 * @param cardsPerPlayer How many cards each is dealt: one more than the number of trading rounds.
 * @returns The auction.
 */
async function openAuction(server: TestServer, names: string[], cardsPerPlayer = 2): Promise<Auction> {
  const ids = await joinAll(server, names);
  expect((await gameMaster(server, 'game', { gameId: 'tradingexchange' })).status).toBe(200);
  expect((await changeSettings(server, { cardsPerPlayer })).status).toBe(200);
  const events = await openEvents(server);
  return { ids, events, exchange: await startExchange(server, events, ROUND_MS) };
}

/**
 * Read the game's settings, as `GET /api/state` gives them.
 * @param server The server, with Trading Exchange chosen.
 * @returns The settings.
 */
async function gameSettings(server: TestServer): Promise<Record<string, number>> {
  return ((await getState(server)) as TradingExchangeState).gameSettings;
}

describe('tradingexchange', () => {
  it('deals each player their cards and opens the auction, tracking who has sent orders', async () => {
    const server = await startServer();
    const ids = await joinAll(server, ['Ada', 'Bo', 'Cy']);
    await gameMaster(server, 'game', { gameId: 'tradingexchange' });
    const lobby = await getState(server);
    expect(lobby).toMatchObject({ lifecycleStage: 'lobby', gameSettings: { cardsPerPlayer: 2, autoSubmitMs: 0 } });
    expect(exchangeIn(lobby).state).toBe('idle');

    expect((await startRound(server, ROUND_MS)).status).toBe(200);

    const started = await getState(server);
    const exchange = exchangeIn(started);
    expect(started.lifecycleStage).toBe('playing');
    expect(exchange).toMatchObject({
      id: 1, state: 'auction', cardsPerPlayer: 2, totalRounds: 3, currentRound: 0, revealedCardCount: 0,
      participants: ids, auctionSubmittedIds: [], trueValue: null,
    });
    for (const id of ids) expect(exchange.playerCards[id]).toHaveLength(2);
    // Players keep the colour the party gave them.
    expect(exchange).not.toHaveProperty('playerColours');
    expect(await submitOrders(server, ids[0], 10, 20)).toEqual({ status: 200, body: { ok: true } });
    expect(await exchangeState(server)).toMatchObject({ state: 'auction', auctionSubmittedIds: [ids[0]] });
  });

  // Node doesn't refuse a start mid-game: it answers 200, and then the game refuses the start.
  it('answers a start mid-game, yet the game carries on unchanged', async () => {
    const server = await startServer();
    const { exchange } = await openAuction(server, ['Ada', 'Bo']);

    expect((await startRound(server, ROUND_MS)).status).toBe(200);

    expect(await exchangeState(server)).toMatchObject({ id: 1, state: 'auction', playerCards: exchange.playerCards });
  });

  it('refuses unknown actions, orders without a bid below the offer or with a negative price, and outsiders', async () => {
    const server = await startServer();
    const { ids: [ada] } = await openAuction(server, ['Ada', 'Bo']);
    const late = await join(server, 'Lee');
    const act = (playerId: string, action: object | null, key = server.playerKey) =>
      post(server, '/api/round/action', { key, playerId, action });

    expect(await act(ada, { type: 'unknown' })).toEqual({ status: 400, body: { ok: false, reason: 'unknown_action' } });
    expect((await act(ada, null)).body).toMatchObject({ reason: 'unknown_action' });
    expect((await act(ada, { type: 'submit_orders' })).body).toMatchObject({ reason: 'invalid_payload' });
    expect((await submitOrders(server, ada, 20, 20)).body).toMatchObject({ reason: 'bid_must_be_less_than_offer' });
    expect((await submitOrders(server, ada, -1, 10)).body).toMatchObject({ reason: 'negative_value' });
    expect(await submitOrders(server, late.playerId, 10, 20)).toEqual({ status: 403, body: { error: 'not_a_player' } });
    // The Game Master's key gets past the route's check, but not the game's own.
    const orders = { type: 'submit_orders', bid: 10, offer: 20 };
    expect((await act(late.playerId, orders, server.gameMasterKey)).body).toMatchObject({ reason: 'not_participant' });
    expect((await exchangeState(server)).auctionSubmittedIds).toEqual([]);
  });

  it('matches crossed auction orders at their midpoint, then opens the first trading round with the rest', async () => {
    const server = await startServer();
    const { ids: [ada, bo, cy], events } = await openAuction(server, ['Ada', 'Bo', 'Cy']);

    const trading = await sendAuctionOrders(server, events, [[ada, 25, 30], [bo, 5, 10], [cy, 8, 28]]);

    expect(trading).toMatchObject({
      currentRound: 1,
      trades: [{ buyerId: ada, buyerName: 'Ada', sellerId: bo, sellerName: 'Bo', price: 17.5 }],
      // As many bids as offers are left.
      orders: [
        { playerId: ada, playerName: 'Ada', bid: null, offer: 30 },
        { playerId: bo, bid: 5, offer: null },
        { playerId: cy, bid: 8, offer: 28 },
      ],
    });
    expect((await getState(server)).lifecycleStage).toBe('playing');
  });

  it('replaces orders sent again, and trades a crossing order at the resting price, clearing each traded side', async () => {
    const server = await startServer();
    const { ids: [ada, bo], events } = await openAuction(server, ['Ada', 'Bo']);
    await sendAuctionOrders(server, events, [[ada, 1, 100], [bo, 1, 100]]);

    await submitOrders(server, ada, 10, 20);
    await submitOrders(server, ada, 20, 30);
    expect((await exchangeState(server)).orders[0]).toMatchObject({ playerId: ada, bid: 20, offer: 30 });
    await submitOrders(server, bo, 5, 15);

    expect(await exchangeState(server)).toMatchObject({
      trades: [{ buyerId: ada, sellerId: bo, price: 20 }],
      orders: [{ playerId: ada, bid: null, offer: 30 }, { playerId: bo, bid: 5, offer: null }],
    });
  });

  it('moves on a round, revealing another card, each time the market goes quiet, and a trade restarts the wait', async () => {
    const server = await startServer();
    const { ids: [ada, bo], events } = await openAuction(server, ['Ada', 'Bo']);
    const first = await sendAuctionOrders(server, events, [[ada, 1, 100], [bo, 1, 100]]);
    const { serverTime } = await getState(server);
    expect(first).toMatchObject({ currentRound: 1, revealedCardCount: 0, roundEndsAt: serverTime + ROUND_MS });

    await moveClock(server, ROUND_MS - 1000);
    await submitOrders(server, ada, 50, 60);
    await submitOrders(server, bo, 10, 40);
    await moveClock(server, ROUND_MS - 1000);
    expect(await exchangeState(server)).toMatchObject({ currentRound: 1, roundEndsAt: serverTime + 2 * ROUND_MS - 1000 });
    await moveClock(server, 1000);
    expect(await exchangeState(server)).toMatchObject({ state: 'trading', currentRound: 2, revealedCardCount: 1 });
    await moveClock(server, ROUND_MS);
    expect(await exchangeState(server)).toMatchObject({ state: 'trading', currentRound: 3, revealedCardCount: 2 });
  });

  it('settles open positions at the cards\' total once the last round ends, ranking players by profit', async () => {
    const server = await startServer();
    const { ids: [ada, bo], events } = await openAuction(server, ['Ada', 'Bo'], 1);
    const trading = await sendAuctionOrders(server, events, [[ada, 1, 100], [bo, 1, 100]]);
    expect(trading).toMatchObject({ totalRounds: 2, trueValue: null });
    await submitOrders(server, ada, 50, 60);
    await submitOrders(server, bo, 10, 40);
    await moveClock(server, ROUND_MS);
    expect(await exchangeState(server)).toMatchObject({ currentRound: 2, trueValue: null });

    await moveClock(server, ROUND_MS);

    const state = await getState(server);
    const total = cardTotal(trading);
    expect(state.lifecycleStage).toBe('complete');
    expect(exchangeIn(state)).toMatchObject({
      state: 'finished', revealedCardCount: 1, roundEndsAt: null, trueValue: total,
      trades: [
        { buyerId: ada, sellerId: bo, price: 50 },
        { buyerId: '__exchange__', buyerName: 'Exchange', sellerId: ada, price: total },
        { buyerId: bo, sellerId: '__exchange__', sellerName: 'Exchange', price: total },
      ],
      // Two cards total at most 26, so Bo, who sold at 50, comes out ahead.
      leaderboard: [{ playerId: bo, playerName: 'Bo', pnl: 50 - total }, { playerId: ada, pnl: total - 50 }],
      winnerIds: [bo],
      winnerNames: ['Bo'],
    });
  });

  it('declares every player on the top profit a winner, and takes setting changes once the game is over', async () => {
    const server = await startServer();
    const { ids: [ada, bo], events } = await openAuction(server, ['Ada', 'Bo'], 1);
    await sendAuctionOrders(server, events, [[ada, 1, 100], [bo, 1, 100]]);

    await moveClock(server, 2 * ROUND_MS);

    expect(await exchangeState(server)).toMatchObject({
      state: 'finished', leaderboard: [{ pnl: 0 }, { pnl: 0 }], winnerIds: [ada, bo], winnerNames: ['Ada', 'Bo'],
    });
    expect((await changeSettings(server, { cardsPerPlayer: 4 })).status).toBe(200);
    expect((await gameSettings(server)).cardsPerPlayer).toBe(4);
  });

  it('takes setting changes only outside a game, and deals the next game by them', async () => {
    const server = await startServer();
    const ids = await joinAll(server, ['Ada', 'Bo']);
    await gameMaster(server, 'game', { gameId: 'tradingexchange' });

    expect(await changeSettings(server, { unknownKey: 42 }))
      .toEqual({ status: 400, body: { ok: false, reason: 'unknown_setting' } });
    for (const cardsPerPlayer of [0, 14, 2.5]) {
      expect((await changeSettings(server, { cardsPerPlayer })).body).toMatchObject({ reason: 'invalid_value' });
    }
    expect(await changeSettings(server, { cardsPerPlayer: 13, autoSubmitMs: 10_000 })).toEqual({ status: 200, body: { ok: true } });
    expect(await gameSettings(server)).toEqual({ cardsPerPlayer: 13, autoSubmitMs: 10_000 });
    await changeSettings(server, { cardsPerPlayer: 3, autoSubmitMs: 0 });
    expect(await gameSettings(server)).toEqual({ cardsPerPlayer: 3, autoSubmitMs: 0 });

    await startRound(server, ROUND_MS);
    const exchange = await exchangeState(server);
    expect(exchange).toMatchObject({ cardsPerPlayer: 3, totalRounds: 4 });
    for (const id of ids) expect(exchange.playerCards[id]).toHaveLength(3);
    expect(await changeSettings(server, { cardsPerPlayer: 2 })).toEqual({ status: 400, body: { ok: false, reason: 'game_active' } });
  });

  it('lets the Game Master end a game early, back to the lobby, but not before it starts', async () => {
    const server = await startServer();
    await joinAll(server, ['Ada', 'Bo']);
    await gameMaster(server, 'game', { gameId: 'tradingexchange' });
    expect(await gameMaster(server, 'end')).toEqual({ status: 400, body: { ok: false, reason: 'not_active' } });
    await startRound(server, ROUND_MS);

    expect(await gameMaster(server, 'end')).toEqual({ status: 200, body: { ok: true } });

    const ended = await getState(server);
    expect(ended.lifecycleStage).toBe('lobby');
    expect(exchangeIn(ended).state).toBe('idle');
  });

  it('starts trading without an ejected player who had not sent their auction orders', async () => {
    const server = await startServer();
    const { ids: [ada, bo, cy] } = await openAuction(server, ['Ada', 'Bo', 'Cy']);
    await submitOrders(server, ada, 10, 20);
    await submitOrders(server, bo, 12, 22);
    await moveClock(server, INACTIVE_AFTER_MS);

    expect((await eject(server, cy)).status).toBe(200);

    const state = await getState(server);
    expect(state).toMatchObject({ lifecycleStage: 'playing', inactivePlayerIds: [] });
    expect(exchangeIn(state)).toMatchObject({ state: 'trading', currentRound: 1, participants: [ada, bo] });
  });
});
