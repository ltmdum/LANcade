import { describe, it, expect } from 'vitest';
import { gameRegistry } from '../games.js';
import { createPlayerStore } from '../../shared/stores/player-store.js';
import { createSessionStore } from '../../shared/stores/session-store.js';
import { withFakeTimers } from '../../shared/tests/helpers.js';

/**
 * Create a real game through the registry with four players in the lobby.
 * @param gameId Registered game id.
 * @returns The game.
 */
function setup(gameId: string) {
  gameRegistry.setEnabledGames([gameId]);
  const playerStore = createPlayerStore();
  const game = gameRegistry.getGame(gameId)!.factory({
    clientGraceMs: 0,
    onStateChange: () => {},
    playerStore,
    sessionStore: createSessionStore(),
  });
  for (const name of ['Alice', 'Bob', 'Carol', 'Dave']) game.joinPlayer({ name });
  return game;
}

describe('who a game waits on', () => {
  describe.each(gameRegistry.getAllRegisteredIds())('%s', (gameId) => {
    it('waits on nobody in the lobby', () => {
      expect(setup(gameId).getWaitingOn()).toEqual([]);
    });
  });

  describe.each(['telepathy', 'alphabetrace', 'fiveletterword'])('%s', (gameId) => {
    it('waits on nobody while a round is played, so nobody can hold it up', async () => {
      await withFakeTimers(() => {
        const game = setup(gameId);
        game.startRound(60_000);

        expect(game.getLifecycleStage()).toBe('playing');
        expect(game.getWaitingOn()).toEqual([]);
      });
    });
  });
});
