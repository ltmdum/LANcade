import { describe, it, expect } from 'vitest';
import type { TakeoverAskResponse } from '@lancade/shared';
import { get, join, moveClock, openEvents, startServer } from '../harness/index.js';
import {
  TAKEOVER_AFTER_MS, answerTakeOver, askToTakeOver, claimGameMaster, gameMasterAway,
} from './game-master-helpers.js';

describe('take-over routes', () => {
  it('confirms the Game Master key, so a returning Game Master can open their link again, but not the player key', async () => {
    const server = await startServer();

    expect(await get(server, `/api/takeover/check?key=${server.gameMasterKey}`)).toEqual({ status: 204, body: '' });
    expect(await get(server, `/api/takeover/check?key=${server.playerKey}`)).toEqual({
      status: 401, body: { error: 'unauthorized' },
    });
  });

  it('refuses while the Game Master is around', async () => {
    const server = await startServer();
    const ada = await join(server, 'Ada');
    await openEvents(server, { key: server.gameMasterKey, page: 'page-1' });
    await moveClock(server, TAKEOVER_AFTER_MS - 1);

    expect(await askToTakeOver(server, ada.playerId)).toEqual({ status: 409, body: { error: 'game_master_online' } });
  });

  it('lets a current player ask once the Game Master has been away, and tells everyone', async () => {
    const server = await startServer();
    const ada = await join(server, 'Ada');
    await gameMasterAway(server);
    const events = await openEvents(server);

    const reply = await askToTakeOver(server, ada.playerId);

    expect(reply).toEqual({ status: 200, body: { token: expect.any(String) } });
    await events.waitForState((state) => state.takeover.request?.name === 'Ada');
  });

  it('refuses someone who is not a current player', async () => {
    const server = await startServer();
    await gameMasterAway(server);

    expect(await askToTakeOver(server, 'stranger')).toEqual({ status: 403, body: { error: 'not_a_player' } });
  });

  it('lets the Game Master answer, and only the Game Master', async () => {
    const server = await startServer();
    const ada = await join(server, 'Ada');
    await gameMasterAway(server);
    const { token } = (await askToTakeOver(server, ada.playerId)).body as TakeoverAskResponse;

    expect((await answerTakeOver(server, true, server.playerKey)).status).toBe(401);
    expect(await answerTakeOver(server, true)).toEqual({ status: 200, body: { ok: true } });

    const claim = await claimGameMaster(server, token);
    expect(claim).toEqual({ status: 200, body: { key: expect.any(String) } });
    const { key } = claim.body as { key: string };
    expect((await get(server, `/api/takeover/check?key=${key}`)).status).toBe(204);
  });

  it('reports an answer when nobody has asked', async () => {
    const server = await startServer();

    expect(await answerTakeOver(server, false)).toEqual({ status: 409, body: { error: 'no_request' } });
  });

  it('refuses a claim that has not been granted', async () => {
    const server = await startServer();

    expect(await claimGameMaster(server, 'nope')).toEqual({ status: 403, body: { error: 'not_granted' } });
  });
});
