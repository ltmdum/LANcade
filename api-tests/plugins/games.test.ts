import { describe, it, expect } from 'vitest';
import type { GamesResponse } from '@lancade/shared';
import { gameMaster, get, getState, startServer } from '../harness/index.js';
import { EVERY_GAME } from './games-config.js';

describe('games', () => {
  it("offers every game, by name, with the project's own config", async () => {
    const server = await startServer();

    const { body } = await get<GamesResponse>(server, `/api/games?key=${server.playerKey}`);

    expect(body).toEqual({ selectedGameId: 'telepathy', games: EVERY_GAME });
  });

  it('starts each game in the lobby when the Game Master chooses it', async () => {
    const server = await startServer();

    for (const game of EVERY_GAME) {
      expect((await gameMaster(server, 'game', { gameId: game.id })).status).toBe(200);
      expect(await getState(server), game.id).toMatchObject({ game, lifecycleStage: 'lobby' });
    }
  });
});
