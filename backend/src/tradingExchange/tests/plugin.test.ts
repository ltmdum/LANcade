import { describe, it, expect } from 'vitest';
import { createPlayerStore } from '../../shared/stores/player-store.js';
import { createSessionStore } from '../../shared/stores/session-store.js';
import { withFakeTimers } from '../../shared/tests/helpers.js';
import { plugin } from '../plugin.js';
import type { BaseGame } from '../../plugins/types.js';
import type { TradingExchangeState } from '@lancade/shared';

/**
 * Make a Trading Exchange game the way the server does.
 * @returns The game and its player store.
 */
function makeGame() {
  const playerStore = createPlayerStore();
  const game: BaseGame = plugin.definition.factory({
    clientGraceMs: 5000,
    onStateChange: () => {},
    playerStore,
    sessionStore: createSessionStore(),
  });
  return { game, playerStore };
}

describe('Trading Exchange plugin', () => {
  it('lets players join and starts in the lobby', () => {
    const { game } = makeGame();
    expect(game.joinPlayer({ name: 'Priya' }).ok).toBe(true);
    expect(game.getLifecycleStage()).toBe('lobby');
    expect(game.getWaitingOn()).toEqual([]);
  });

  it('waits on everyone for their auction orders once the game starts', async () => {
    await withFakeTimers(() => {
      const { game } = makeGame();
      const a = game.joinPlayer({ name: 'Priya' }).playerId!;
      const b = game.joinPlayer({ name: 'Kai' }).playerId!;
      expect(game.startRound(30000).ok).toBe(true);
      expect(game.getLifecycleStage()).toBe('playing');
      expect(game.getWaitingOn().sort()).toEqual([a, b].sort());

      expect(game.handleAction?.(a, { type: 'submit_orders', bid: 10, offer: 40 }).ok).toBe(true);
      expect(game.getWaitingOn()).toEqual([b]);
      expect(game.removePlayer(b)).toBe(false);
      expect(game.endGame?.().ok).toBe(true);
    });
  });

  it('takes setting changes between games', () => {
    const { game } = makeGame();
    expect(game.updateSettings?.({ cardsPerPlayer: 3 }).ok).toBe(true);
    expect((game.getState() as TradingExchangeState).gameSettings.cardsPerPlayer).toBe(3);
  });

  it('has no words or votes to submit', () => {
    const { game } = makeGame();
    expect(game.submitWord('p', 'word').ok).toBe(false);
    expect(game.submitVotes('p', {}).ok).toBe(false);
  });
});
