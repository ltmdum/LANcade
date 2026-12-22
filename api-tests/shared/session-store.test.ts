import { describe, it, expect } from 'vitest';
import { get, put, startServer } from '../harness/index.js';

describe('session store', () => {
  it('keeps the word-reuse setting for the session as last set, allowing reuse until it is set', async () => {
    const server = await startServer();
    const path = `/api/game-master/word-reuse?key=${server.gameMasterKey}`;

    expect((await get(server, path)).body).toEqual({ enabled: true });
    await put(server, path, { enabled: false });
    expect((await get(server, path)).body).toEqual({ enabled: false });
    await put(server, path, { enabled: true });
    expect((await get(server, path)).body).toEqual({ enabled: true });
  });
});
