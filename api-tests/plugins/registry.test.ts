import { describe, it, expect } from 'vitest';
import type { GamesResponse } from '@lancade/shared';
import { gameMaster, get, getState, startServer } from '../harness/index.js';
import { gamesConfig } from './games-config.js';

/** Two games, in the opposite order to the server's own list. */
const TWO_GAMES = { games: [{ id: 'multicat' }, { id: 'telepathy' }] };

describe('game registry', () => {
  it("offers only the configured games, in the config's order, starting on the first", async () => {
    const server = await startServer({ GAMES_CONFIG_PATH: gamesConfig(TWO_GAMES) });

    const { body } = await get<GamesResponse>(server, `/api/games?key=${server.playerKey}`);

    expect(body).toEqual({
      selectedGameId: 'multicat',
      games: [{ id: 'multicat', name: 'Category Clash: Multicat' }, { id: 'telepathy', name: 'Telepathy' }],
    });
    expect((await getState(server)).game).toEqual({ id: 'multicat', name: 'Category Clash: Multicat' });
  });

  it('lets the Game Master choose only a configured game', async () => {
    const server = await startServer({ GAMES_CONFIG_PATH: gamesConfig(TWO_GAMES) });

    expect(await gameMaster(server, 'game', { gameId: 'quickfire' })).toEqual({ status: 400, body: { error: 'unknown_game' } });
    expect(await gameMaster(server, 'game', { gameId: 'telepathy' }))
      .toEqual({ status: 200, body: { ok: true, selectedGameId: 'telepathy' } });
  });
});
