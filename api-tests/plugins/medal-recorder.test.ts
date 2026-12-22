import { describe, it, expect } from 'vitest';
import type { TelepathyState } from '@lancade/shared';
import {
  gameMaster, getState, join, openEvents, post, startRound, startServer, type EventStream, type TestServer,
} from '../harness/index.js';
import { playRound, type PlayerWord } from '../games/mindMatch/helpers.js';
import { joinShortMindMatch, medals } from './medals.js';

/**
 * A round's words in which Ada and Bo match, and Cy matches nobody.
 * @param players Ada, Bo and Cy's player IDs.
 * @returns Each player's ID and word.
 */
function pairMatches([ada, bo, cy]: string[]): PlayerWord[] {
  return [[ada, 'apple'], [bo, 'apple'], [cy, 'zebra']];
}

/**
 * Play Mind Match until Ada and Bo, who match every round, win together and Cy comes third.
 * @param server The server.
 * @param events An open event stream.
 * @param players Ada, Bo and Cy's player IDs.
 */
async function playToWin(server: TestServer, events: EventStream, players: string[]): Promise<void> {
  await playRound(server, events, pairMatches(players));
  expect((await playRound(server, events, pairMatches(players))).lifecycleStage).toBe('complete');
}

/**
 * Play a round of Telepathy that ends the game: everyone's cards, lowest first.
 * @param server The server, on Telepathy with its last level set to start.
 */
async function placeEveryCard(server: TestServer): Promise<void> {
  expect((await startRound(server)).status).toBe(200);
  const { telepathy } = await getState(server) as TelepathyState;
  const cards = Object.entries(telepathy.hands!).flatMap(([playerId, hand]) => hand.map((card) => ({ card, playerId })));
  for (const { playerId } of cards.sort((a, b) => a.card - b.card)) {
    const reply = await post(server, `/api/round/action?key=${server.playerKey}`, { playerId, action: { type: 'place' } });
    expect(reply.status).toBe(200);
  }
}

describe('medal recorder', () => {
  it('awards the medals once the game is complete, and only once', async () => {
    const server = await startServer();
    const players = await joinShortMindMatch(server, ['Ada', 'Bo', 'Cy']);
    const events = await openEvents(server);

    expect(await playRound(server, events, pairMatches(players))).not.toHaveProperty('olympics');
    expect((await playRound(server, events, pairMatches(players))).lifecycleStage).toBe('complete');
    await join(server, 'Di');

    expect((await getState(server)).olympics).toEqual({ Ada: medals(1, 0, 0), Bo: medals(1, 0, 0), Cy: medals(0, 0, 1) });
  });

  it('keeps the medals awarded when players are ejected, renamed or join on the results screen', async () => {
    const server = await startServer();
    const [ada, bo, cy] = await joinShortMindMatch(server, ['Ada', 'Bo', 'Cy']);
    await playToWin(server, await openEvents(server), [ada, bo, cy]);

    expect((await gameMaster(server, 'eject', { playerId: cy })).status).toBe(200);
    expect((await post(server, '/api/players/join', { key: server.playerKey, playerId: ada, name: 'Adele' })).status).toBe(200);
    const di = (await join(server, 'Di')).playerId;
    const taken = await post(server, '/api/players/join', { key: server.playerKey, playerId: di, name: 'cy' });
    expect(taken).toEqual({ status: 409, body: { error: 'name_taken' } });
    expect((await post(server, '/api/players/join', { key: server.playerKey, playerId: di, name: 'Dee' })).status).toBe(200);

    expect((await getState(server)).olympics).toEqual({ Adele: medals(1, 0, 0), Bo: medals(1, 0, 0), Cy: medals(0, 0, 1) });
  });

  it('awards the medals for the next game, even when it ends the same way', async () => {
    const server = await startServer();
    const players = await joinShortMindMatch(server, ['Ada', 'Bo', 'Cy']);
    const events = await openEvents(server);
    await playToWin(server, events, players);

    expect((await gameMaster(server, 'end')).status).toBe(200);
    await playToWin(server, events, players);

    expect((await getState(server)).olympics?.Ada).toEqual(medals(2, 0, 0));
  });

  it('awards nothing for a game without medals', async () => {
    const server = await startServer();
    await join(server, 'Ada');
    await join(server, 'Bo');
    expect((await gameMaster(server, 'game', { gameId: 'telepathy' })).status).toBe(200);
    // Start on the last level, so placing every card in order wins the game.
    expect((await gameMaster(server, 'settings', { settings: { startingRound: 100 } })).status).toBe(200);

    await placeEveryCard(server);

    const state = await getState(server);
    expect(state.lifecycleStage).toBe('complete');
    expect(state).not.toHaveProperty('olympics');
  });
});
