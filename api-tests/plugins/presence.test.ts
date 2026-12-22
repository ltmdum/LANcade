import { describe, it, expect } from 'vitest';
import {
  OFFLINE_AFTER_MS, gameMaster, getState, join, joinAll, moveClock, openEvents, post, startGame, startServer,
  type TestServer,
} from '../harness/index.js';

/**
 * Send a player's heartbeat, as their page does every few seconds.
 * @param server The server.
 * @param playerId The player.
 */
async function heartbeat(server: TestServer, playerId: string): Promise<void> {
  expect((await post(server, `/api/heartbeat?key=${server.playerKey}&playerId=${playerId}`)).status).toBe(204);
}

describe('presence', () => {
  describe('inactive players', () => {
    it('marks a player inactive once the game has waited on them for 15 s, and tells everyone, until they act', async () => {
      const server = await startServer();
      const [alice, bob, carol] = await joinAll(server, ['Alice', 'Bob', 'Carol']);
      // Mind Match waits on everyone who has yet to send a word.
      await startGame(server, 'mindmatch');
      const events = await openEvents(server);
      await moveClock(server, 10_000);
      // Their devices stay online, so only the game's wait can change anything.
      for (const id of [alice, bob, carol]) await heartbeat(server, id);

      await moveClock(server, 4_000);
      expect((await getState(server)).inactivePlayerIds).toEqual([]);
      await moveClock(server, 1_000);
      const marked = await events.waitForState((state) => state.inactivePlayerIds.length > 0);
      expect(marked.inactivePlayerIds).toEqual([alice, bob, carol].sort());

      await post(server, '/api/round/submit', { key: server.playerKey, playerId: alice, word: 'apple' });
      await events.waitForState((state) => state.inactivePlayerIds.join() === [bob, carol].sort().join());
    });
  });

  describe('offline players', () => {
    it('marks a device offline 15 s after its last heartbeat, or after its player joined, until it sends another', async () => {
      const server = await startServer();
      const [alice, bob] = await joinAll(server, ['Alice', 'Bob']);
      await moveClock(server, 14_000);
      await heartbeat(server, alice);
      await join(server, 'Carol');

      await moveClock(server, 1_000);
      expect((await getState(server)).offlinePlayerIds).toEqual([bob]);

      await heartbeat(server, bob);
      await moveClock(server, 1_000);
      expect((await getState(server)).offlinePlayerIds).toEqual([]);
    });

    it('forgets players who leave the session', async () => {
      const server = await startServer();
      const [alice, bob] = await joinAll(server, ['Alice', 'Bob']);
      await moveClock(server, OFFLINE_AFTER_MS);
      expect((await getState(server)).offlinePlayerIds).toEqual([alice, bob].sort());

      await gameMaster(server, 'eject', { playerId: alice });

      expect((await getState(server)).offlinePlayerIds).toEqual([bob]);
    });
  });
});
