import { describe, it, expect } from 'vitest';
import { getState, join, moveClock, openEvents, post, startServer, type TestServer } from '../harness/index.js';

/** Sessions reset once nobody has sent a heartbeat for 15 s, then 1 s more. */
const RESETS_WHEN_EMPTY = { FIRST_PLAYER_GAME_MASTER: 'true', RESET_WHEN_EMPTY_MS: '1000' };

/** Each kind of device that sends heartbeats, as the query string it sends. */
const DEVICES: [string, (server: TestServer, playerId: string) => string][] = [
  ['a device that has not joined', (server) => `key=${server.playerKey}`],
  ['a player', (server, playerId) => `key=${server.playerKey}&playerId=${playerId}`],
  ['a Game Master page', (server) => `key=${server.gameMasterKey}&page=page-1`],
];

describe('heartbeat route', () => {
  it('records a heartbeat for the player and answers with no body', async () => {
    const server = await startServer();
    const ada = await join(server, 'Ada');
    const bo = await join(server, 'Bo');
    await moveClock(server, 10_000);

    const reply = await post(server, `/api/heartbeat?key=${server.playerKey}&playerId=${ada.playerId}`);
    await moveClock(server, 5_000);

    expect(reply).toEqual({ status: 204, body: '' });
    expect((await getState(server)).offlinePlayerIds).toEqual([bo.playerId]);
  });

  it('accepts a heartbeat from a device that has not joined yet', async () => {
    const server = await startServer();

    expect(await post(server, `/api/heartbeat?key=${server.playerKey}`)).toEqual({ status: 204, body: '' });
  });

  it('counts every device that sends a heartbeat, joined or not', async () => {
    for (const [device, query] of DEVICES) {
      const server = await startServer(RESETS_WHEN_EMPTY);
      const ada = await join(server, 'Ada');
      const { sessionId } = await getState(server);

      await post(server, `/api/heartbeat?${query(server, ada.playerId)}`);
      await moveClock(server, 16_000);

      expect((await getState(server)).sessionId, device).not.toBe(sessionId);
    }
  });

  it('refuses a heartbeat without a valid key, recording nothing', async () => {
    const server = await startServer(RESETS_WHEN_EMPTY);
    const ada = await join(server, 'Ada');
    const { sessionId } = await getState(server);
    await moveClock(server, 10_000);

    const reply = await post(server, `/api/heartbeat?key=WRONG&playerId=${ada.playerId}`);
    await moveClock(server, 5_000);
    expect(reply.status).toBe(401);
    expect((await getState(server)).offlinePlayerIds).toEqual([ada.playerId]);

    // Counted as a device, it would have reset the session 16 s after it was sent.
    await moveClock(server, 11_000);
    expect((await getState(server)).sessionId).toBe(sessionId);
  });

  it('records a heartbeat from a Game Master page, and from the Game Master as a player', async () => {
    const server = await startServer();
    const ada = await join(server, 'Ada');
    const bo = await join(server, 'Bo');
    await moveClock(server, 10_000);

    const reply = await post(server, `/api/heartbeat?key=${server.gameMasterKey}&playerId=${ada.playerId}&page=page-1`);
    await moveClock(server, 5_000);

    expect(reply.status).toBe(204);
    expect(await getState(server)).toMatchObject({ gameMasterId: ada.playerId, offlinePlayerIds: [bo.playerId] });
  });

  it('records a heartbeat from a Game Master page that only watches, with no player', async () => {
    const server = await startServer();

    await post(server, `/api/heartbeat?key=${server.gameMasterKey}&page=page-1`);

    expect(await getState(server)).toMatchObject({ gameMasterId: null, takeover: { noGameMasterYet: false } });
  });

  it('tells everyone when a heartbeat changes which player is the Game Master', async () => {
    const server = await startServer();
    const ada = await join(server, 'Ada');
    const events = await openEvents(server);

    // The clock stays still, so only the heartbeat can broadcast.
    await post(server, `/api/heartbeat?key=${server.gameMasterKey}&playerId=${ada.playerId}&page=page-1`);

    await events.waitForState((state) => state.gameMasterId === ada.playerId);
  });

  it('records no Game Master heartbeat from a player page', async () => {
    const server = await startServer();
    const ada = await join(server, 'Ada');

    await post(server, `/api/heartbeat?key=${server.playerKey}&playerId=${ada.playerId}&page=page-1`);

    expect(await getState(server)).toMatchObject({ gameMasterId: null, takeover: { noGameMasterYet: true } });
  });
});
