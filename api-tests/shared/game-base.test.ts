import { describe, it, expect } from 'vitest';
import { getState, join, moveClock, startServer } from '../harness/index.js';

describe('game base', () => {
  it('sends the players, the category settings and the server time in every game state', async () => {
    const server = await startServer();
    const mira = await join(server, 'Mira');
    const now = await moveClock(server, 1500);

    expect(await getState(server)).toMatchObject({
      players: [{ id: mira.playerId, name: 'Mira' }],
      // Telepathy has no categories.
      settings: { selectedCategory: 'General', categories: [] },
      serverTime: now,
    });
  });
});
