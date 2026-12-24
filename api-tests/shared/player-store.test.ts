import { describe, it, expect } from 'vitest';
import type { JoinPlayerResponse } from '@lancade/shared';
import {
  OFFLINE_AFTER_MS, asGame, gameMaster, getState, join, joinAll, moveClock, post, startGame, startServer,
} from '../harness/index.js';
import { levelOf, losingPlacer, placeCard } from '../games/telepathy/helpers.js';

describe('player store', () => {
  it('lists the players by name, each with an ID the server gave them', async () => {
    const server = await startServer();
    // A device may send an ID of its own making; the server never uses it.
    const zoeJoins = { key: server.playerKey, name: 'Zoe', playerId: 'abc123' };
    const zoe = await post<JoinPlayerResponse>(server, '/api/players/join', zoeJoins);
    const alex = await join(server, 'Alex');
    const eve = await join(server, 'Eve');
    // An accented letter sorts with its own letter.
    const emile = await join(server, 'Émile');

    expect(zoe.body.playerId).toMatch(/^[0-9a-f]{16}$/);
    expect((await getState(server)).players).toEqual([
      { id: alex.playerId, name: 'Alex' },
      { id: emile.playerId, name: 'Émile' },
      { id: eve.playerId, name: 'Eve' },
      { id: zoe.body.playerId, name: 'Zoe' },
    ]);
  });

  it('keeps a player\'s ID when they join again under a new name', async () => {
    const server = await startServer();
    const sam = await join(server, 'Sam');

    const rejoin = { key: server.playerKey, playerId: sam.playerId, name: 'Sammy' };
    const renamed = await post(server, '/api/players/join', rejoin);

    expect(renamed).toEqual({ status: 200, body: { playerId: sam.playerId, name: 'Sammy', waiting: false } });
    expect((await getState(server)).players).toEqual([{ id: sam.playerId, name: 'Sammy' }]);
  });

  it('refuses a name another player has, in any case', async () => {
    const server = await startServer();
    // As JavaScript lowercases them: a final Σ becomes ς, and İ an i with a combining dot.
    const pairs = [['Alex', 'alex'], ['ÉMILE', 'émile'], ['ΝΊΚΟΣ', 'Νίκος'], ['İLKER', 'i\u0307lker']];

    for (const [taken, name] of pairs) {
      await join(server, taken);
      const reply = await post(server, '/api/players/join', { key: server.playerKey, name });
      expect(reply, name).toEqual({ status: 409, body: { error: 'name_taken' } });
    }
  });

  it('removes an ejected player, whose name someone new may then take', async () => {
    const server = await startServer();
    const alex = await join(server, 'Alex');

    expect((await gameMaster(server, 'eject', { playerId: alex.playerId })).status).toBe(200);
    expect((await getState(server)).players).toEqual([]);
    const ejectedAgain = await gameMaster(server, 'eject', { playerId: alex.playerId });
    expect(ejectedAgain).toEqual({ status: 404, body: { error: 'player_not_found' } });

    const again = await join(server, 'Alex');
    expect(again.playerId).not.toBe(alex.playerId);
  });

  it('still names an ejected player in the level they lost', async () => {
    const server = await startServer();
    const names = ['Ada', 'Bo', 'Cy'];
    const ids = await joinAll(server, names);
    await startGame(server, 'telepathy');
    const placedBy = losingPlacer(await levelOf(server));
    await placeCard(server, placedBy);
    // Between levels, only a player whose device has gone quiet may be ejected.
    await moveClock(server, OFFLINE_AFTER_MS);

    expect((await gameMaster(server, 'eject', { playerId: placedBy })).status).toBe(200);
    const state = asGame(await getState(server), 'telepathy');
    const name = names[ids.indexOf(placedBy)];
    expect(state.players.map((player) => player.name)).not.toContain(name);
    expect(state.telepathy.lossDetails).toMatchObject({ placedByName: name });
  });
});
