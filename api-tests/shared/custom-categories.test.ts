import { describe, it, expect } from 'vitest';
import { gameMaster, getState, join, moveClock, post, startServer, type TestServer } from '../harness/index.js';
import { gamesConfig } from '../plugins/games-config.js';

/** The games that offer categories. Alphabet Race, where the case adds one, comes back afresh third. */
const CATEGORY_GAMES = ['multicat', 'quickfire', 'alphabetrace', 'lastwordstanding'];

/**
 * Choose a game as Game Master, a fresh copy of it, and read the categories it offers.
 * @param server The server.
 * @param gameId The game's ID.
 * @returns The categories.
 */
async function categoriesOf(server: TestServer, gameId: string): Promise<string[]> {
  expect((await gameMaster(server, 'game', { gameId })).status).toBe(200);
  return (await getState(server)).settings.categories;
}

describe('custom categories', () => {
  it('are offered in every category game, and kept when a game is chosen afresh, for the rest of the session', async () => {
    const server = await startServer();
    await categoriesOf(server, 'alphabetrace');

    expect((await gameMaster(server, 'category', { addCustom: 'Volcanoes' })).status).toBe(200);

    for (const gameId of CATEGORY_GAMES) expect(await categoriesOf(server, gameId), gameId).toContain('Volcanoes');
  });

  it('are dropped when the session resets, keeping the built-in ones', async () => {
    // The session resets once nobody has sent a heartbeat for 15 s, then 1 s more, back to its first game.
    const server = await startServer({
      FIRST_PLAYER_GAME_MASTER: 'true', RESET_WHEN_EMPTY_MS: '1000', GAMES_CONFIG_PATH: gamesConfig({ games: [{ id: 'multicat' }] }),
    });
    const ada = await join(server, 'Ada');
    await post(server, `/api/heartbeat?key=${server.playerKey}&playerId=${ada.playerId}`);
    const builtIn = (await getState(server)).settings.categories;
    expect((await gameMaster(server, 'category', { addCustom: 'Snacks' })).status).toBe(200);
    expect((await getState(server)).settings.categories).toContain('Snacks');

    await moveClock(server, 16_000);

    expect((await getState(server)).settings.categories).toEqual(builtIn);
  });
});
