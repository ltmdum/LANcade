import { describe, it, expect } from 'vitest';
import type { CatalogueResponse } from '@lancade/shared';
import { get, startServer, type TestServer } from '../harness/index.js';
import { gamesConfig } from './games-config.js';

/**
 * Read the catalogue with the player key.
 * @param server The server.
 * @returns The catalogue's games.
 */
async function catalogue(server: TestServer): Promise<CatalogueResponse['games']> {
  const reply = await get<CatalogueResponse>(server, `/api/catalogue?key=${server.playerKey}`);
  expect(reply.status).toBe(200);
  return reply.body.games;
}

describe('game catalogue', () => {
  it('describes every game players can play here, with its players', async () => {
    const games = await catalogue(await startServer());

    const quickFire = games.find((game) => game.id === 'quickfire');
    expect(quickFire?.minPlayers).toBe(1);
    expect(quickFire).not.toHaveProperty('maxPlayers');
    expect(games.find((game) => game.id === 'telepathy')).toMatchObject({ minPlayers: 2, maxPlayers: 20 });
    // The shape check ignores text, so the whole catalogue is frozen here, as both servers write it.
    expect(games).toMatchSnapshot();
  });

  it('describes each game in a short name, one line, three short how-to-play lines and a line icon', async () => {
    for (const game of await catalogue(await startServer())) {
      expect(game.shortName.length, game.id).toBeGreaterThan(0);
      expect(game.tagline.length, game.id).toBeGreaterThan(0);
      expect(game.tagline.length, game.id).toBeLessThanOrEqual(45);
      expect(game.name, game.id).toBe(game.family ? `${game.family}: ${game.shortName}` : game.shortName);
      expect(game.howToPlay, game.id).toHaveLength(3);
      for (const line of game.howToPlay) expect(line.length, game.id).toBeLessThanOrEqual(55);
      expect(game.icon, game.id).toMatch(/^<svg [^>]*viewBox="0 0 24 24"[^>]*stroke="currentColor"[^>]*>.+<\/svg>$/);
    }
  });

  it("lists only the configured games, in the config's order", async () => {
    const config = gamesConfig({ games: [{ id: 'multicat' }, { id: 'telepathy' }] });

    const games = await catalogue(await startServer({ GAMES_CONFIG_PATH: config }));

    expect(games.map((game) => game.id)).toEqual(['multicat', 'telepathy']);
  });

  it('needs a valid key', async () => {
    const server = await startServer();

    expect((await get(server, '/api/catalogue?key=WRONG')).status).toBe(401);
  });
});
