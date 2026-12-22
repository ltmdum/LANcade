import { describe, it, expect } from 'vitest';
import {
  INACTIVE_AFTER_MS, gameMaster, getState, joinAll, moveClock, startGame, startServer, type TestServer,
} from '../harness/index.js';
import { EVERY_GAME } from './games-config.js';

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
  describe.each(EVERY_GAME.map(({ id }) => id))('%s', (gameId) => {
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
