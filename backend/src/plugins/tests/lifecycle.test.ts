import { describe, it, expect } from 'vitest';
import type { LifecycleStage } from '@lancade/shared';
import { canSwitchGames } from '../lifecycle.js';
import { gameRegistry } from '../games.js';
import { createPlayerStore } from '../../shared/stores/player-store.js';
import { createSessionStore } from '../../shared/stores/session-store.js';

/**
 * Create a Telepathy game through the registry, with two players joined.
 * @returns The game instance.
 */
function createTelepathyGame() {
  gameRegistry.setEnabledGames(['telepathy']);
  const game = gameRegistry.getGame('telepathy')!.factory({
    clientGraceMs: 0,
    onStateChange: () => {},
    playerStore: createPlayerStore(),
    sessionStore: createSessionStore(),
  });
  game.joinPlayer({ name: 'Alice' });
  game.joinPlayer({ name: 'Bob' });
  return game;
}

describe('canSwitchGames', () => {
  it('allows switching when no game has been chosen', () => {
    expect(canSwitchGames(null)).toBe(true);
  });

  it('refuses switching during a Telepathy round', () => {
    const game = createTelepathyGame();
    game.startRound(0);

    expect(game.getLifecycleStage()).toBe('playing');
    expect(canSwitchGames(game)).toBe(false);
  });

  it.each<[LifecycleStage, boolean]>([
    ['lobby', true],
    ['playing', false],
    ['between-rounds', false],
    ['complete', true],
  ])('in the %s stage, allows switching: %s', (stage, allowed) => {
    expect(canSwitchGames({ getLifecycleStage: () => stage })).toBe(allowed);
  });
});
