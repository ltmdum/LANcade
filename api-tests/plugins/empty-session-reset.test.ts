import path from 'node:path';
import { describe, it, expect } from 'vitest';
import type { CategoryClashState } from '@lancade/shared';
import {
  CLIENT_GRACE_MS, OFFLINE_AFTER_MS, fixtureDir, gameMaster, getState, join, joinAll, moveClock, post, startGame,
  startServer, type TestServer,
} from '../harness/index.js';

/** Sessions reset once nobody is connected, with the first player as Game Master. */
const RESETS = { FIRST_PLAYER_GAME_MASTER: 'true' };

/**
 * Send a heartbeat from a device that hasn't joined.
 * @param server The server.
 */
async function heartbeat(server: TestServer): Promise<void> {
  expect((await post(server, `/api/heartbeat?key=${server.playerKey}`)).status).toBe(204);
}

/**
 * The session's ID, which changes when it resets.
 * @param server The server.
 * @returns The ID.
 */
async function sessionId(server: TestServer): Promise<string> {
  return (await getState(server)).sessionId;
}

/**
 * Play a Quick Fire round that one player wins with the only word, to the results.
 * @param server The server, with its players joined.
 * @param winner The player who wins.
 */
async function winQuickFire(server: TestServer, winner: string): Promise<void> {
  const { round } = (await startGame(server, 'quickfire', 1_000)) as CategoryClashState;
  const as = { key: server.playerKey, playerId: winner };
  expect((await post(server, '/api/round/submit', { ...as, word: `${round.letter}ab` })).status).toBe(200);
  // The round ends after its 1 s and the 5 s grace for late finishes.
  await moveClock(server, 1_000 + CLIENT_GRACE_MS);
  expect((await post(server, '/api/round/votes', { ...as, downvotedWordIds: [] })).status).toBe(200);
}

describe('empty-session reset', () => {
  it('resets the session 10 minutes after every device went quiet for 15 s, and only once until one comes back', async () => {
    const server = await startServer(RESETS);
    const first = await sessionId(server);
    await heartbeat(server);

    await moveClock(server, OFFLINE_AFTER_MS + 10 * 60_000 - 1_000);
    expect(await sessionId(server)).toBe(first);
    await moveClock(server, 1_000);
    const second = await sessionId(server);
    expect(second).not.toBe(first);

    await moveClock(server, 30 * 60_000);
    expect(await sessionId(server)).toBe(second);
  });

  it('waits RESET_WHEN_EMPTY_MS once every device has gone quiet, starting again with each heartbeat', async () => {
    const server = await startServer({ ...RESETS, RESET_WHEN_EMPTY_MS: '5000' });
    const first = await sessionId(server);
    await heartbeat(server);

    await moveClock(server, 19_000);
    await heartbeat(server);
    await moveClock(server, 19_000);
    expect(await sessionId(server)).toBe(first);
    await moveClock(server, 1_000);
    expect(await sessionId(server)).not.toBe(first);
  });

  it('leaves alone a session no device has sent a heartbeat to', async () => {
    const server = await startServer({ ...RESETS, RESET_WHEN_EMPTY_MS: '5000' });
    const first = await sessionId(server);
    await join(server, 'Alice');

    await moveClock(server, 60_000);

    expect(await getState(server)).toMatchObject({ sessionId: first, players: [{ name: 'Alice' }] });
  });

  it('forgets the players, medals, custom categories, colours, who was offline and the Game Master', async () => {
    // Quick Fire is the only game, so the session starts it again once reset.
    const games = { games: [{ id: 'quickfire', displayName: 'Quick Fire' }] };
    const config = path.join(fixtureDir({ 'games.config.json': JSON.stringify(games) }), 'games.config.json');
    const server = await startServer({ ...RESETS, RESET_WHEN_EMPTY_MS: '1000', GAMES_CONFIG_PATH: config });
    const [alice] = await joinAll(server, ['Alice', 'Bob']);
    await winQuickFire(server, alice);
    await gameMaster(server, 'category', { addCustom: 'Snacks' });
    await post(server, `/api/heartbeat?key=${server.gameMasterKey}&page=page-1`);

    await moveClock(server, OFFLINE_AFTER_MS);
    const before = await getState(server);
    expect(before).toMatchObject({
      olympics: { Alice: { gold: 1 } },
      settings: { categories: expect.arrayContaining(['Snacks']) },
      offlinePlayerIds: before.players.map((player) => player.id).sort(),
      takeover: { noGameMasterYet: false },
    });
    expect(before.players).toHaveLength(2);

    await moveClock(server, 1_000);
    const after = await getState(server);
    expect(after).toMatchObject({ players: [], offlinePlayerIds: [], takeover: { noGameMasterYet: true } });
    expect(after.sessionId).not.toBe(before.sessionId);
    expect(after.playerColours).toEqual({});
    expect(after.olympics).toBeUndefined();
    expect(after.settings.categories).not.toContain('Snacks');
  });
});
