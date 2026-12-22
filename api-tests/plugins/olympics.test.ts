import { describe, it, expect } from 'vitest';
import { getState, joinGame, openEvents, startServer } from '../harness/index.js';
import { playRound, shortenGame } from '../games/mindMatch/helpers.js';
import { medals } from './medals.js';

describe('olympics', () => {
  it("adds each game's medals to the session's tally", async () => {
    const server = await startServer();
    const [ada, bo, cy] = await joinGame(server, 'mindmatch', ['Ada', 'Bo', 'Cy']);
    await shortenGame(server);
    const events = await openEvents(server);

    // Ada wins alone on 6, and Bo and Cy tie for second on 3.
    await playRound(server, events, [[ada, 'apple'], [bo, 'apple'], [cy, 'zebra']]);
    await playRound(server, events, [[ada, 'kiwi'], [bo, 'mango'], [cy, 'kiwi']]);
    // The next game: Bo and Cy win together on 6, and Ada comes third with nothing.
    await playRound(server, events, [[ada, 'apple'], [bo, 'pear'], [cy, 'pear']]);
    await playRound(server, events, [[ada, 'apple'], [bo, 'pear'], [cy, 'pear']]);

    expect((await getState(server)).olympics).toEqual({
      Ada: medals(1, 0, 1),
      Bo: medals(1, 1, 0),
      Cy: medals(1, 1, 0),
    });
  });
});
