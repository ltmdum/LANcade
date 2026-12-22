import { describe, it, expect } from 'vitest';
import { gameMaster, getState, joinAll, startRound, startServer } from '../harness/index.js';
import { levelOf, losingPlacer, placeCard, placeEveryCard } from '../games/telepathy/helpers.js';

describe('switching games', () => {
  it('lets the Game Master switch games in the lobby or once the game is complete, never while it is underway', async () => {
    const server = await startServer();
    await joinAll(server, ['Ada', 'Bo']);
    const switchGame = () => gameMaster(server, 'game', { gameId: 'telepathy' });
    const refused = { status: 409, body: { error: 'round_active' } };

    expect((await switchGame()).status).toBe(200);
    // Two players hold all 100 cards at level 50, Telepathy's last level for two.
    await gameMaster(server, 'settings', { settings: { startingRound: 50 } });
    expect((await startRound(server)).status).toBe(200);
    expect(await getState(server)).toMatchObject({ lifecycleStage: 'playing' });
    expect(await switchGame()).toEqual(refused);

    await placeCard(server, losingPlacer(await levelOf(server)));
    expect(await getState(server)).toMatchObject({ lifecycleStage: 'between-rounds' });
    expect(await switchGame()).toEqual(refused);

    await gameMaster(server, 'end');
    await startRound(server);
    await placeEveryCard(server, await levelOf(server));
    expect(await getState(server)).toMatchObject({ lifecycleStage: 'complete', telepathy: { phase: 'won' } });
    expect((await switchGame()).status).toBe(200);
  });
});
