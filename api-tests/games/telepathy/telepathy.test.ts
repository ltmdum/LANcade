import { describe, it, expect } from 'vitest';
import type { TelepathyGameState } from '@lancade/shared';
import {
  gameMaster, getState, join, moveClock, openEvents, post, startRound, startServer, submitWord, vote,
  type EventStream, type TestServer,
} from '../../harness/index.js';
import { eject, INACTIVE_AFTER_MS } from '../../plugins/waiting-players-helpers.js';
import {
  cardsInPlay, dealNextLevel, joinTelepathy, loseLevel, placeCard, setStartingLevel, waitForLevel, waitForTelepathy, winLevel,
  type HeldCard, type TelepathyServerState,
} from './helpers.js';

/**
 * Start the chosen game's first level, past its countdown, and wait for the deal on the stream.
 * @param server The server.
 * @param events An open event stream.
 * @returns The level's first state.
 */
async function startLevel(server: TestServer, events: EventStream): Promise<TelepathyServerState> {
  expect((await startRound(server)).status).toBe(200);
  return waitForLevel(events);
}

describe('telepathy', () => {
  it('waits in the lobby with no hands, needs 2 players to start, and deals each player as many cards as the level', async () => {
    const server = await startServer();
    const [ada] = await joinTelepathy(server, ['Ada']);
    const events = await openEvents(server);

    expect(await startRound(server)).toEqual({ status: 409, body: { error: 'not_enough_players' } });
    const { playerId: bo } = await join(server, 'Bo');
    expect(await getState(server)).toMatchObject({
      lifecycleStage: 'lobby', gameSettings: { startingRound: 8 }, telepathy: { phase: 'idle', hands: null },
    });
    const { lifecycleStage, telepathy } = await startLevel(server, events);

    expect(lifecycleStage).toBe('playing');
    expect(telepathy).toMatchObject({
      phase: 'playing', round: 8, targetRound: 50, totalCardsInRound: 16, totalPlaced: 0, lastPlaced: null,
    });
    expect(Object.keys(telepathy.hands!).sort()).toEqual([ada, bo].sort());
    expect(Object.values(telepathy.hands!).map((hand) => hand.length)).toEqual([8, 8]);
  });

  it("places a player's lowest card, and loses the level on a card while lower ones are held, naming the lowest one's holder even once ejected", async () => {
    const server = await startServer();
    const ids = await joinTelepathy(server, ['Ada', 'Bo', 'Cy']);
    const nameOf = (id: string) => ['Ada', 'Bo', 'Cy'][ids.indexOf(id)];
    const events = await openEvents(server);
    const [first] = cardsInPlay((await startLevel(server, events)).telepathy);

    expect(await placeCard(server, first.playerId)).toEqual({ status: 200, body: { ok: true } });
    const placed = await waitForTelepathy(events, ({ telepathy }) => telepathy.totalPlaced === 1);
    expect(placed.telepathy).toMatchObject({ phase: 'playing', lastPlaced: first.card });
    // The player whose lowest card is highest places it, while both others hold lower ones.
    const [blocker, , placer] = lowestCards(placed.telepathy);
    expect(await placeCard(server, placer.playerId)).toEqual({ status: 400, body: { ok: false, reason: 'round_lost' } });
    const lossDetails = {
      placedByPlayerId: placer.playerId, placedByName: nameOf(placer.playerId), placedCard: placer.card,
      blockedByPlayerId: blocker.playerId, blockedByName: nameOf(blocker.playerId), blockedCard: blocker.card, round: 7,
    };
    expect(await waitForTelepathy(events, ({ telepathy }) => telepathy.phase === 'lost')).toMatchObject({
      lifecycleStage: 'between-rounds', telepathy: { hands: null, lossDetails },
    });

    // Between levels, only a player whose device has gone quiet may be ejected.
    await moveClock(server, INACTIVE_AFTER_MS);
    expect((await eject(server, blocker.playerId)).status).toBe(200);
    expect(((await getState(server)) as TelepathyServerState).telepathy.lossDetails).toEqual(lossDetails);
  });

  it('completes a level once every card is placed in order, then deals the next level up to everyone, with a player who joined between levels', async () => {
    const server = await startServer();
    const [ada] = await joinTelepathy(server, ['Ada', 'Bo']);
    const events = await openEvents(server);
    expect((await setStartingLevel(server, 1)).status).toBe(200);
    const [first, second] = cardsInPlay((await startLevel(server, events)).telepathy);

    expect((await placeCard(server, first.playerId)).status).toBe(200);
    expect(await placeCard(server, first.playerId)).toEqual({ status: 400, body: { ok: false, reason: 'no_cards' } });
    expect((await placeCard(server, second.playerId)).status).toBe(200);
    expect(await waitForTelepathy(events, ({ telepathy }) => telepathy.phase === 'round_complete')).toMatchObject({
      lifecycleStage: 'between-rounds', telepathy: { round: 1, totalPlaced: 2, lastPlaced: second.card },
    });
    expect(await placeCard(server, ada)).toEqual({ status: 400, body: { ok: false, reason: 'not_playing' } });
    const cy = await join(server, 'Cy');

    expect(cy.waiting).toBe(false);
    expect(await dealNextLevel(server, cy.playerId)).toEqual({ status: 200, body: { ok: true } });
    const { telepathy } = await waitForLevel(events);
    expect(telepathy).toMatchObject({ round: 2, targetRound: 33, totalCardsInRound: 6, lastPlaced: null });
    expect(telepathy.hands![cy.playerId]).toHaveLength(2);
  });

  it('deals the level below once a level is lost, but never below level 1', async () => {
    const server = await startServer();
    const [ada] = await joinTelepathy(server, ['Ada', 'Bo']);
    const events = await openEvents(server);
    await setStartingLevel(server, 2);
    await loseLevel(server, events, (await startLevel(server, events)).telepathy);

    expect(await dealNextLevel(server, ada)).toEqual({ status: 200, body: { ok: true } });
    const below = await waitForLevel(events);
    expect(below.telepathy).toMatchObject({ round: 1, totalCardsInRound: 2, lossDetails: null });
    await loseLevel(server, events, below.telepathy);
    expect((await dealNextLevel(server, ada)).status).toBe(200);
    expect((await waitForLevel(events)).telepathy).toMatchObject({ round: 1, totalCardsInRound: 2 });
  });

  it.each([
    ['complete', 40, winLevel],
    ['lost', 30, loseLevel],
  ])('never deals more cards than the deck holds when 2 players join once a level is %s at level %i', async (_outcome, level, endLevel) => {
    const server = await startServer();
    const [ada] = await joinTelepathy(server, ['Ada', 'Bo']);
    const events = await openEvents(server);
    await setStartingLevel(server, level);
    await endLevel(server, events, (await startLevel(server, events)).telepathy);
    await join(server, 'Cy');
    await join(server, 'Di');

    expect((await dealNextLevel(server, ada)).status).toBe(200);
    const { telepathy } = await waitForLevel(events);
    expect(telepathy).toMatchObject({ round: 25, targetRound: 25, totalCardsInRound: 100 });
    expect(Object.values(telepathy.hands!).map((hand) => hand.length)).toEqual([25, 25, 25, 25]);
  });

  it('starts no higher than the final level, wins the game once it is complete, and is back in the lobby once ended', async () => {
    const server = await startServer();
    await joinTelepathy(server, ['Ada', 'Bo']);
    const events = await openEvents(server);
    await setStartingLevel(server, 100);
    const final = await startLevel(server, events);

    expect(final.telepathy).toMatchObject({ round: 50, targetRound: 50, totalCardsInRound: 100 });
    expect(await winLevel(server, events, final.telepathy)).toMatchObject({
      lifecycleStage: 'complete', telepathy: { phase: 'won', hands: null, totalPlaced: 100, lastPlaced: 100 },
    });
    expect(await gameMaster(server, 'end')).toEqual({ status: 200, body: { ok: true } });
    expect(await waitForTelepathy(events, ({ telepathy }) => telepathy.phase === 'idle')).toMatchObject({
      lifecycleStage: 'lobby', telepathy: { round: 1, hands: null },
    });
  });

  it('ends the game from a level in play or a level complete, back in the lobby at level 1 with no hands', async () => {
    const server = await startServer();
    await joinTelepathy(server, ['Ada', 'Bo']);
    const events = await openEvents(server);
    const ended = { lifecycleStage: 'lobby', telepathy: { phase: 'idle', round: 1, hands: null, totalPlaced: 0 } };
    await setStartingLevel(server, 1);

    await startLevel(server, events);
    expect(await gameMaster(server, 'end')).toEqual({ status: 200, body: { ok: true } });
    expect(await waitForTelepathy(events, ({ telepathy }) => telepathy.phase === 'idle')).toMatchObject(ended);
    await winLevel(server, events, (await startLevel(server, events)).telepathy);
    expect((await gameMaster(server, 'end')).status).toBe(200);
    expect(await waitForTelepathy(events, ({ telepathy }) => telepathy.phase === 'idle')).toMatchObject(ended);
  });

  it('tells everyone each starting level the Game Master sets, and starts at the last one', async () => {
    const server = await startServer();
    await joinTelepathy(server, ['Ada', 'Bo']);
    const events = await openEvents(server);
    const startingLevelIs = (level: number) =>
      waitForTelepathy(events, ({ gameSettings }) => gameSettings.startingRound === level);

    expect(await setStartingLevel(server, 3)).toEqual({ status: 200, body: { ok: true } });
    await startingLevelIs(3);
    expect((await setStartingLevel(server, 5)).status).toBe(200);
    await startingLevelIs(5);
    expect((await startLevel(server, events)).telepathy).toMatchObject({ round: 5, totalCardsInRound: 10 });
  });

  it('refuses an unknown or missing action, a card outside a level, moving on before a level is over, and words and votes', async () => {
    const server = await startServer();
    const [ada] = await joinTelepathy(server, ['Ada', 'Bo']);
    const events = await openEvents(server);
    const refusal = (reason: string) => ({ status: 400, body: { ok: false, reason } });
    const act = (action: { type: string } | null) =>
      post(server, '/api/round/action', { key: server.playerKey, playerId: ada, action });

    expect(await act({ type: 'shuffle' })).toEqual(refusal('unknown_action'));
    expect(await act(null)).toEqual(refusal('unknown_action'));
    expect(await placeCard(server, ada)).toEqual(refusal('not_playing'));
    expect(await dealNextLevel(server, ada)).toEqual(refusal('not_lost'));
    expect(await submitWord(server, ada, 'seven')).toEqual(refusal('not_supported'));
    expect(await vote(server, ada, 'accept')).toEqual(refusal('not_supported'));
    await startLevel(server, events);
    expect(await dealNextLevel(server, ada)).toEqual(refusal('not_lost'));
  });
});

/**
 * Each player's lowest card in play, lowest first.
 * @param telepathy A level being played.
 * @returns One card per player who holds any.
 */
function lowestCards(telepathy: TelepathyGameState): HeldCard[] {
  const cards = cardsInPlay(telepathy);
  return cards.filter((held, index) => cards.findIndex((other) => other.playerId === held.playerId) === index);
}
