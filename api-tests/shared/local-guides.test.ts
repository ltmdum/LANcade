import { describe, it, expect } from 'vitest';
import { fixtureDir, get, startServer } from '../harness/index.js';

describe('local guides', () => {
  it('serves the guides from DOCS_DIR on an offline host', async () => {
    const docs = fixtureDir({ 'games/quickfire.html': '<p>Quick Fire</p>' });
    const server = await startServer({ OFFLINE_HOST: 'true', DOCS_DIR: docs });

    expect(await get(server, '/docs/games/quickfire.html')).toEqual({ status: 200, body: '<p>Quick Fire</p>' });
  });
});
