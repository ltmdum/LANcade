import { describe, it, expect } from 'vitest';
import { gameMaster, getState, join, joinAll, startServer } from '../harness/index.js';

describe('player colours', () => {
  it('gives each newcomer the first colour nobody has, then the one fewest have, and keeps it while they stay', async () => {
    const server = await startServer();
    const first = await joinAll(server, ['Ada', 'Bo', 'Cy']);
    expect((await getState(server)).playerColours).toEqual({ [first[0]]: 0, [first[1]]: 1, [first[2]]: 2 });

    // There are 8 colours.
    const ids = [...first, ...(await joinAll(server, ['Di', 'Ed', 'Flo', 'Gus', 'Hal', 'Ivy', 'Jo']))];
    const { playerColours } = await getState(server);
    expect(ids.map((id) => playerColours[id])).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 0, 1]);
  });

  it('frees the colour of someone who leaves for the next newcomer', async () => {
    const server = await startServer();
    const [ada, bo, cy] = await joinAll(server, ['Ada', 'Bo', 'Cy']);

    await gameMaster(server, 'eject', { playerId: bo });
    const di = await join(server, 'Di');

    const { playerColours } = await getState(server);
    expect(playerColours).toEqual({ [ada]: 0, [cy]: 2, [di.playerId]: 1 });
  });
});
