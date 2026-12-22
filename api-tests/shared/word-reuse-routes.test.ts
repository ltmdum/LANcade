import { describe, it, expect } from 'vitest';
import { get, put, startServer, type TestServer } from '../harness/index.js';

/**
 * Read the word reuse setting with the Game Master key.
 * @param server The server.
 * @returns The status and body.
 */
function readSetting(server: TestServer) {
  return get(server, `/api/game-master/word-reuse?key=${server.gameMasterKey}`);
}

describe('word reuse routes', () => {
  it('allows words from previous games until the Game Master turns it off', async () => {
    const server = await startServer();
    expect(await readSetting(server)).toEqual({ status: 200, body: { enabled: true } });

    const reply = await put(server, '/api/game-master/word-reuse', { key: server.gameMasterKey, enabled: false });

    expect(reply).toEqual({ status: 200, body: { ok: true, enabled: false } });
    expect((await readSetting(server)).body).toEqual({ enabled: false });
  });

  it('rejects anything but a boolean, leaving the setting alone', async () => {
    const server = await startServer();
    await put(server, '/api/game-master/word-reuse', { key: server.gameMasterKey, enabled: false });

    for (const enabled of ['false', 0, { x: null }, null]) {
      const reply = await put(server, '/api/game-master/word-reuse', { key: server.gameMasterKey, enabled });
      expect(reply, JSON.stringify(enabled)).toEqual({ status: 400, body: { error: 'invalid_value' } });
    }
    expect((await readSetting(server)).body).toEqual({ enabled: false });
  });

  it('refuses reads and writes without the Game Master key', async () => {
    const server = await startServer();

    expect((await get(server, `/api/game-master/word-reuse?key=${server.playerKey}`)).status).toBe(401);
    expect((await put(server, '/api/game-master/word-reuse', { key: server.playerKey, enabled: false })).status).toBe(401);
    expect((await readSetting(server)).body).toEqual({ enabled: true });
  });
});
