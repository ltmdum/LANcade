import { describe, it, expect } from 'vitest';
import { gameMaster, get, post, startServer } from '../harness/index.js';

describe('access keys', () => {
  it('lets the Game Master key use the Game Master routes, and the player key only the others', async () => {
    const server = await startServer();

    expect((await get(server, `/api/state?key=${server.gameMasterKey}`)).status).toBe(200);
    expect((await gameMaster(server, 'game', { gameId: 'telepathy' })).status).toBe(200);
    expect((await get(server, `/api/state?key=${server.playerKey}`)).status).toBe(200);
    const asPlayer = await post(server, '/api/game-master/game', { key: server.playerKey, gameId: 'telepathy' });
    expect(asPlayer).toEqual({ status: 401, body: { error: 'unauthorized' } });
  });

  it('refuses a key that is unknown, missing, not text or of the wrong length', async () => {
    const server = await startServer();
    // Keys are upper case letters and digits.
    const unknown = 'x'.repeat(server.playerKey.length);

    for (const query of [`?key=${unknown}`, '', '?key=short', `?key=${server.gameMasterKey}extra`]) {
      expect(await get(server, `/api/state${query}`), query).toEqual({ status: 401, body: { error: 'unauthorized' } });
    }
    const numberKey = await post(server, '/api/players/join', { key: 12345678, name: 'Ada' });
    expect(numberKey).toEqual({ status: 401, body: { error: 'unauthorized' } });
  });
});
