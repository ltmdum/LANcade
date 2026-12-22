import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import type { CatalogueResponse } from '@lancade/shared';
import { get, startServer, type TestServer } from '../harness/index.js';

/** The folder the LANcade website publishes, holding each demo video and its still. */
const DOCS_VIDEOS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'docs', 'videos');

/**
 * Read the catalogue's games that have a demo video.
 * @param server The server.
 * @returns The games with a video.
 */
async function gamesWithVideos(server: TestServer): Promise<CatalogueResponse['games']> {
  const { body } = await get<CatalogueResponse>(server, `/api/catalogue?key=${server.playerKey}`);
  return body.games.filter((game) => game.videoUrl);
}

describe('demo videos', () => {
  it('are published from docs/videos on the LANcade website, each with the still the tiles show', async () => {
    const games = await gamesWithVideos(await startServer());

    expect(games.length).toBeGreaterThan(0);
    for (const game of games) {
      const name = /^https:\/\/ltmdum\.github\.io\/LANcade\/videos\/(\w+)\.mp4$/.exec(game.videoUrl!)?.[1];
      expect(game.posterUrl, game.id).toBe(`https://ltmdum.github.io/LANcade/videos/${name}.jpg`);
      expect(fs.existsSync(path.join(DOCS_VIDEOS, `${name}.mp4`)), game.id).toBe(true);
      expect(fs.existsSync(path.join(DOCS_VIDEOS, `${name}.jpg`)), game.id).toBe(true);
    }
  });

  it("come from the server's own copies on an offline host", async () => {
    const games = await gamesWithVideos(await startServer({ OFFLINE_HOST: 'true' }));

    expect(games.find((game) => game.id === 'quickfire'))
      .toMatchObject({ videoUrl: '/docs/videos/quickfire.mp4', posterUrl: '/docs/videos/quickfire.jpg' });
    for (const game of games) expect(game.videoUrl, game.id).toMatch(/^\/docs\/videos\/\w+\.mp4$/);
  });
});
