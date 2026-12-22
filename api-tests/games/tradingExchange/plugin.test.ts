import { describe, it, expect } from 'vitest';
import { gameMaster, getState, joinAll, moveClock, startRound, startServer, submitWord, vote } from '../../harness/index.js';
import { INACTIVE_AFTER_MS } from '../../plugins/waiting-players-helpers.js';
import { submitOrders } from './helpers.js';

describe('Trading Exchange plugin', () => {
  it('waits on no one in the lobby, then on each player until they send their auction orders', async () => {
    const server = await startServer();
    const [priya, kai] = await joinAll(server, ['Priya', 'Kai']);
    await gameMaster(server, 'game', { gameId: 'tradingexchange' });
    await moveClock(server, INACTIVE_AFTER_MS);
    expect(await getState(server)).toMatchObject({ lifecycleStage: 'lobby', inactivePlayerIds: [] });

    expect((await startRound(server, 30_000)).status).toBe(200);
    await moveClock(server, INACTIVE_AFTER_MS);
    expect(await getState(server)).toMatchObject({ lifecycleStage: 'playing', inactivePlayerIds: [priya, kai].sort() });
    await submitOrders(server, priya, 10, 40);

    expect((await getState(server)).inactivePlayerIds).toEqual([kai]);
  });

  it('has no words or votes to submit', async () => {
    const server = await startServer();
    const [priya] = await joinAll(server, ['Priya', 'Kai']);
    await gameMaster(server, 'game', { gameId: 'tradingexchange' });
    const refused = { status: 400, body: { ok: false, reason: 'not_supported' } };

    expect(await submitWord(server, priya, 'word')).toEqual(refused);
    expect(await vote(server, priya, 'accept')).toEqual(refused);
  });
});
