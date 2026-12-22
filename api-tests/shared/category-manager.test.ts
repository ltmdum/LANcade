import { describe, it, expect } from 'vitest';
import { gameMaster, getState, join, startGame, startServer } from '../harness/index.js';

describe('category manager', () => {
  it('selects the first category by default, or General in a game without categories', async () => {
    const server = await startServer();
    expect((await getState(server)).settings).toEqual({ categories: [], selectedCategory: 'General' });

    await gameMaster(server, 'game', { gameId: 'quickfire' });

    const { settings } = await getState(server);
    expect(settings.categories.length).toBeGreaterThan(1);
    expect(settings.selectedCategory).toBe(settings.categories[0]);
  });

  it('chooses a category the game offers, and refuses one it does not', async () => {
    const server = await startServer();
    await gameMaster(server, 'game', { gameId: 'quickfire' });
    const second = (await getState(server)).settings.categories[1];

    expect(await gameMaster(server, 'category', { category: second })).toEqual({ status: 200, body: { ok: true, category: second } });
    expect((await getState(server)).settings.selectedCategory).toBe(second);
    expect(await gameMaster(server, 'category', { category: 'Not a category' }))
      .toEqual({ status: 400, body: { ok: false, reason: 'unknown_category' } });
  });

  it('refuses to change the category during a round', async () => {
    const server = await startServer();
    await join(server, 'Ada');
    const { settings } = await startGame(server, 'quickfire');

    for (const choice of [{ category: settings.categories[1] }, { random: true }]) {
      const reply = await gameMaster(server, 'category', choice);
      expect(reply, JSON.stringify(choice)).toEqual({ status: 400, body: { ok: false, reason: 'round_active' } });
    }
  });
});
