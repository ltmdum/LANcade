import { describe, it, expect } from 'vitest';
import { fixtureDir, get, startServer } from '../harness/index.js';

describe('global error handler', () => {
  it('answers a request that fails with a generic JSON 500, leaking nothing', async () => {
    const server = await startServer({ STATIC_DIR: fixtureDir({ 'index.html': '<p>LANcade</p>' }) });

    // Express fails to decode the invite link's key, so the error reaches the global handler.
    expect(await get(server, '/p/%')).toEqual({ status: 500, body: { error: 'internal_error' } });
  });
});
