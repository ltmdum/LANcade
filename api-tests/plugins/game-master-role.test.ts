import { describe, it, expect } from 'vitest';
import type { TakeoverAskResponse, TakeoverClaimResponse } from '@lancade/shared';
import { get, getState, join, moveClock, openEvents, startGame, startServer, type TestServer } from '../harness/index.js';
import {
  OFFLINE_AFTER_MS, TAKEOVER_AFTER_MS, answerTakeOver, askToTakeOver, becomeGameMaster, claimGameMaster,
  gameMasterAway, gameMasterHeartbeat, untilGameMasterSlotFree,
} from './game-master-helpers.js';

/** How long the Game Master has to answer a request to take over. */
const ANSWER_WITHIN_MS = 5_000;

/** Sessions reset once no device has sent a heartbeat for 15 s, then 1 s more. */
const RESETS_WHEN_EMPTY = { FIRST_PLAYER_GAME_MASTER: 'true', RESET_WHEN_EMPTY_MS: '1000' };

/** How long after its last heartbeat such a session resets, on the 1 s sweep. */
const RESET_AFTER_MS = OFFLINE_AFTER_MS + 1000;

/**
 * Whether players may ask to take over now.
 * @param server The server.
 * @returns The state's `takeover.available`.
 */
async function takeoverAvailable(server: TestServer): Promise<boolean> {
  return (await getState(server)).takeover.available;
}

/**
 * Ask a Game Master page's question as the server answers it, without connecting.
 * @param server The server.
 * @param page The page's id.
 * @returns The status `GET /api/state` answers that page with.
 */
async function pageStatus(server: TestServer, page: string): Promise<number> {
  return (await get(server, `/api/state?key=${server.gameMasterKey}&page=${page}`)).status;
}

/**
 * The answer to a key the server no longer takes as the Game Master's.
 * @param server The server.
 * @param newGameMaster The name of whoever took over, or `''` after a reset.
 * @returns The reply `GET /api/state` gives such a key.
 */
function handedOver(server: TestServer, newGameMaster: string) {
  return { status: 410, body: { error: 'game_master_handed_over', playerUrl: `/p/${server.playerKey}?newGameMaster=${newGameMaster}` } };
}

describe('Game Master role', () => {
  it('starts with the Game Master key from its startup lines', async () => {
    const server = await startServer();

    expect((await get(server, `/api/takeover/check?key=${server.gameMasterKey}`)).status).toBe(204);
  });

  describe('offering a take-over', () => {
    it("offers it once 20 seconds have passed since the Game Master page's last heartbeat", async () => {
      const server = await startServer();
      await gameMasterHeartbeat(server, 'page-1');
      await moveClock(server, 10_000);
      await gameMasterHeartbeat(server, 'page-1');

      await moveClock(server, TAKEOVER_AFTER_MS - 1);
      expect(await takeoverAvailable(server)).toBe(false);
      await moveClock(server, 1);
      expect(await takeoverAvailable(server)).toBe(true);
    });

    it('offers it only while the game needs a Game Master', async () => {
      const server = await startServer();
      await join(server, 'Ada');
      await join(server, 'Bo');
      await gameMasterAway(server);
      expect(await takeoverAvailable(server)).toBe(true);

      // Telepathy never waits on anyone, so its levels never need the Game Master.
      await startGame(server, 'telepathy');

      expect(await takeoverAvailable(server)).toBe(false);
    });

    it('never offers it before any Game Master has connected, by default', async () => {
      const server = await startServer();
      const ada = await join(server, 'Ada');
      await moveClock(server, TAKEOVER_AFTER_MS * 10);

      expect((await getState(server)).takeover).toMatchObject({ available: false, noGameMasterYet: true });
      expect(await askToTakeOver(server, ada.playerId)).toEqual({ status: 409, body: { error: 'game_master_online' } });
    });

    it('with first-player Game Master on, lets the first player become Game Master straight away', async () => {
      const server = await startServer({ FIRST_PLAYER_GAME_MASTER: 'true' });
      const ada = await join(server, 'Ada');
      expect((await getState(server)).takeover).toMatchObject({ available: true, noGameMasterYet: true });

      const key = await becomeGameMaster(server, ada.playerId);

      expect((await get(server, `/api/takeover/check?key=${key}`)).status).toBe(204);
      expect(await get(server, `/api/state?key=${server.gameMasterKey}`)).toEqual(handedOver(server, 'Ada'));
    });
  });

  describe('asking to take over', () => {
    it('gives the Game Master 5 seconds to answer, then hands over', async () => {
      const server = await startServer();
      const ada = await join(server, 'Ada');
      await gameMasterAway(server);
      const now = await moveClock(server, 0);
      const { token } = (await askToTakeOver(server, ada.playerId)).body as TakeoverAskResponse;
      expect((await getState(server)).takeover.request?.endsAt).toBe(now + ANSWER_WITHIN_MS);

      await moveClock(server, ANSWER_WITHIN_MS - 1);
      expect((await claimGameMaster(server, token)).status).toBe(403);
      await moveClock(server, 1);
      expect((await claimGameMaster(server, token)).status).toBe(200);
    });

    it('takes only the first request, and tells everyone who asked', async () => {
      const server = await startServer();
      const ada = await join(server, 'Ada');
      const bo = await join(server, 'Bo');
      await gameMasterAway(server);
      const now = await moveClock(server, 0);
      const events = await openEvents(server);

      await askToTakeOver(server, ada.playerId);

      expect(await askToTakeOver(server, bo.playerId)).toEqual({ status: 409, body: { error: 'already_requested' } });
      const state = await events.waitForState((s) => s.takeover.request !== null);
      expect(state.takeover).toEqual({
        available: false,
        noGameMasterYet: false,
        request: { playerId: ada.playerId, name: 'Ada', endsAt: now + ANSWER_WITHIN_MS },
      });
    });

    it('hands over when the Game Master accepts, retiring the old key', async () => {
      const server = await startServer();
      const ada = await join(server, 'Ada');
      const page = await openEvents(server, { key: server.gameMasterKey, page: 'page-1' });
      await moveClock(server, TAKEOVER_AFTER_MS);
      const { token } = (await askToTakeOver(server, ada.playerId)).body as TakeoverAskResponse;

      expect((await answerTakeOver(server, true)).status).toBe(200);

      expect(await page.waitForHandover()).toEqual({ playerUrl: `/p/${server.playerKey}?newGameMaster=Ada` });
      const { key } = (await claimGameMaster(server, token)).body as TakeoverClaimResponse;
      expect(key).not.toBe(server.gameMasterKey);
      expect(await get(server, `/api/state?key=${server.gameMasterKey}`)).toEqual(handedOver(server, 'Ada'));
      expect((await getState(server)).takeover.request).toBeNull();
    });

    it('keeps the Game Master when they decline, and stops offering a take-over', async () => {
      const server = await startServer();
      const ada = await join(server, 'Ada');
      await gameMasterAway(server);
      const { token } = (await askToTakeOver(server, ada.playerId)).body as TakeoverAskResponse;

      expect((await answerTakeOver(server, false)).status).toBe(200);

      expect((await claimGameMaster(server, token)).status).toBe(403);
      expect((await get(server, `/api/takeover/check?key=${server.gameMasterKey}`)).status).toBe(204);
      expect((await getState(server)).takeover).toMatchObject({ available: false, request: null });
    });

    it('lets only the requester claim the key, and only once', async () => {
      const server = await startServer();
      const ada = await join(server, 'Ada');
      await gameMasterAway(server);
      const { token } = (await askToTakeOver(server, ada.playerId)).body as TakeoverAskResponse;
      await answerTakeOver(server, true);

      expect((await claimGameMaster(server, 'someone-else')).status).toBe(403);
      expect((await claimGameMaster(server, token)).status).toBe(200);
      expect((await claimGameMaster(server, token)).status).toBe(403);
    });

    it('waits for the new Game Master before offering a take-over again', async () => {
      const server = await startServer();
      const ada = await join(server, 'Ada');
      await gameMasterAway(server);
      await askToTakeOver(server, ada.playerId);
      await answerTakeOver(server, true);

      await moveClock(server, TAKEOVER_AFTER_MS - 1);
      expect(await takeoverAvailable(server)).toBe(false);
      await moveClock(server, 1);
      expect(await takeoverAvailable(server)).toBe(true);
    });
  });

  describe('the Game Master connection', () => {
    it('keeps a second device out while the first Game Master page is still there', async () => {
      const server = await startServer();
      await openEvents(server, { key: server.gameMasterKey, page: 'page-1' });
      await moveClock(server, OFFLINE_AFTER_MS - 1);

      expect(await get(server, `/api/events?key=${server.gameMasterKey}&page=page-2`)).toEqual({
        status: 409,
        body: { error: 'game_master_already_connected', message: expect.any(String) },
      });
      expect(await pageStatus(server, 'page-2')).toBe(409);
    });

    it('lets the same page reconnect straight away, replacing its stale connection', async () => {
      const server = await startServer();
      await openEvents(server, { key: server.gameMasterKey, page: 'page-1' });
      await moveClock(server, 1000);
      await gameMasterHeartbeat(server, 'page-1');

      await openEvents(server, { key: server.gameMasterKey, page: 'page-1' });
    });

    it('lets a second device in once the Game Master page has been silent for a while', async () => {
      const server = await startServer();
      await openEvents(server, { key: server.gameMasterKey, page: 'page-1' });
      await moveClock(server, 5000);
      await gameMasterHeartbeat(server, 'page-1');

      await moveClock(server, OFFLINE_AFTER_MS - 1);
      expect(await pageStatus(server, 'page-2')).toBe(409);
      await moveClock(server, 1);
      await openEvents(server, { key: server.gameMasterKey, page: 'page-2' });
    });

    it('frees the slot when the Game Master page disconnects', async () => {
      const server = await startServer();
      const page = await openEvents(server, { key: server.gameMasterKey, page: 'page-1' });

      page.close();
      await untilGameMasterSlotFree(server, 'page-2');

      await openEvents(server, { key: server.gameMasterKey, page: 'page-2' });
    });

    it('ignores a disconnect from a page that no longer holds the slot', async () => {
      const server = await startServer();
      const first = await openEvents(server, { key: server.gameMasterKey, page: 'page-1' });
      await moveClock(server, OFFLINE_AFTER_MS);
      await openEvents(server, { key: server.gameMasterKey, page: 'page-2' });

      first.close();

      expect(await pageStatus(server, 'page-3')).toBe(409);
    });

    it('counts a connection as the Game Master being there', async () => {
      const server = await startServer();
      await openEvents(server, { key: server.gameMasterKey, page: 'page-1' });

      await moveClock(server, TAKEOVER_AFTER_MS - 1);
      expect(await takeoverAvailable(server)).toBe(false);
      await moveClock(server, 1);
      expect(await takeoverAvailable(server)).toBe(true);
    });
  });

  describe('which player is the Game Master', () => {
    it('knows nobody before the Game Master page says who it plays as', async () => {
      const server = await startServer();
      await join(server, 'Ada');
      await openEvents(server, { key: server.gameMasterKey, page: 'page-1' });

      expect((await getState(server)).gameMasterId).toBeNull();
    });

    it("takes the player from the Game Master page's heartbeat, telling everyone only when that changes", async () => {
      const server = await startServer();
      const ada = await join(server, 'Ada');
      const events = await openEvents(server);
      await gameMasterHeartbeat(server, 'page-1', ada.playerId);
      await events.waitForState((state) => state.gameMasterId === ada.playerId);

      await gameMasterHeartbeat(server, 'page-1', ada.playerId);
      await join(server, 'Bo');

      // Had the second heartbeat told everyone, its state would come before Bo's.
      const next = await events.waitForState(() => true);
      expect(next.players.map((player) => player.name)).toContain('Bo');
    });

    it('forgets the player once the Game Master only watches', async () => {
      const server = await startServer();
      const ada = await join(server, 'Ada');
      await gameMasterHeartbeat(server, 'page-1', ada.playerId);

      await gameMasterHeartbeat(server, 'page-1');

      expect((await getState(server)).gameMasterId).toBeNull();
    });

    it('ignores a second Game Master page kept out of the connection', async () => {
      const server = await startServer();
      const ada = await join(server, 'Ada');
      const bo = await join(server, 'Bo');
      await openEvents(server, { key: server.gameMasterKey, page: 'page-1' });
      await gameMasterHeartbeat(server, 'page-1', ada.playerId);

      await gameMasterHeartbeat(server, 'page-2', bo.playerId);

      expect((await getState(server)).gameMasterId).toBe(ada.playerId);
    });

    it('forgets the old Game Master on a take-over', async () => {
      const server = await startServer();
      const ada = await join(server, 'Ada');
      const bo = await join(server, 'Bo');
      await gameMasterHeartbeat(server, 'page-1', ada.playerId);
      await moveClock(server, TAKEOVER_AFTER_MS);

      await askToTakeOver(server, bo.playerId);
      await answerTakeOver(server, true);

      expect((await getState(server)).gameMasterId).toBeNull();
    });

    it('forgets the Game Master on a reset', async () => {
      const server = await startServer(RESETS_WHEN_EMPTY);
      const ada = await join(server, 'Ada');
      await gameMasterHeartbeat(server, 'page-1', ada.playerId);

      await moveClock(server, RESET_AFTER_MS);

      expect((await getState(server)).gameMasterId).toBeNull();
    });
  });

  describe('resetting', () => {
    it('lets the next player become Game Master straight away, as on a fresh start', async () => {
      const server = await startServer(RESETS_WHEN_EMPTY);
      const ada = await join(server, 'Ada');
      const adasKey = await becomeGameMaster(server, ada.playerId);
      await openEvents(server, { key: adasKey, page: 'ada-page' });
      await gameMasterHeartbeat(server, 'ada-page', ada.playerId, adasKey);

      await moveClock(server, RESET_AFTER_MS);

      expect((await getState(server)).takeover).toMatchObject({ available: true, noGameMasterYet: true });
      const bo = await join(server, 'Bo');
      const bosKey = await becomeGameMaster(server, bo.playerId);
      await openEvents(server, { key: bosKey, page: 'bo-page' });
    });

    it('retires the old Game Master key without naming a new Game Master', async () => {
      const server = await startServer(RESETS_WHEN_EMPTY);
      const ada = await join(server, 'Ada');
      const adasKey = await becomeGameMaster(server, ada.playerId);
      await gameMasterHeartbeat(server, 'ada-page', ada.playerId, adasKey);

      await moveClock(server, RESET_AFTER_MS);

      expect(await get(server, `/api/state?key=${server.gameMasterKey}`)).toEqual(handedOver(server, ''));
      expect(await get(server, `/api/state?key=${adasKey}`)).toEqual(handedOver(server, ''));
    });

    it('drops a request still waiting for the Game Master', async () => {
      // The session resets 1 s after a take-over is offered: 15 s, then 6 s more, after the last heartbeat.
      const server = await startServer({ FIRST_PLAYER_GAME_MASTER: 'true', RESET_WHEN_EMPTY_MS: '6000' });
      await gameMasterAway(server);
      const ada = await join(server, 'Ada');
      await askToTakeOver(server, ada.playerId);
      expect((await getState(server)).takeover.request).toMatchObject({ name: 'Ada' });

      await moveClock(server, 1000);

      expect((await getState(server)).takeover.request).toBeNull();
      const bo = await join(server, 'Bo');
      const key = await becomeGameMaster(server, bo.playerId);
      expect(await answerTakeOver(server, true, key)).toEqual({ status: 409, body: { error: 'no_request' } });
    });
  });
});
