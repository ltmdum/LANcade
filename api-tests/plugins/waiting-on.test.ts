import { describe, it, expect } from 'vitest';
import { gameMaster, getState, joinAll, moveClock, startGame, startServer, type TestServer } from '../harness/index.js';

/** Every game in `games.config.json`. */
const GAMES = [
  'telepathy', 'quickfire', 'multicat', 'lastwordstanding', 'fiveletterword', 'mindmatch', 'alphabetrace',
  'undercoveragent', 'doublebluff', 'tradingexchange', 'ninedash',
];

/** How long a game must wait on a player before they count as inactive. */
const INACTIVE_AFTER_MS = 15_000;

/**
 * Start a server with four players in its lobby.
 * @returns The server.
 */
async function lobbyOfFour(): Promise<TestServer> {
  const server = await startServer();
  await joinAll(server, ['Alice', 'Bob', 'Carol', 'Dave']);
  return server;
}

// The players a game waits on show as inactive once it has waited on them for 15 s.
describe('who a game waits on', () => {
  describe.each(GAMES)('%s', (gameId) => {
    it('waits on nobody in the lobby', async () => {
      const server = await lobbyOfFour();
      expect((await gameMaster(server, 'game', { gameId })).status).toBe(200);

      await moveClock(server, INACTIVE_AFTER_MS);

      expect(await getState(server)).toMatchObject({ lifecycleStage: 'lobby', inactivePlayerIds: [] });
    });
  });

  describe.each(['telepathy', 'alphabetrace', 'fiveletterword'])('%s', (gameId) => {
    it('waits on nobody while a round is played, so nobody can hold it up', async () => {
      const server = await lobbyOfFour();
      await startGame(server, gameId);

      await moveClock(server, INACTIVE_AFTER_MS);

      expect(await getState(server)).toMatchObject({ lifecycleStage: 'playing', inactivePlayerIds: [] });
    });
  });
});
