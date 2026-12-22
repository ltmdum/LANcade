import { describe, it, expect } from 'vitest';
import type { BaseGame, GamePlugin } from '../../plugins/types.js';
import { plugin as multicat } from '../../multicat/plugin.js';
import { plugin as quickFire } from '../../quickFire/plugin.js';
import { plugin as alphabetRace } from '../../alphabetRace/plugin.js';
import { plugin as lastWordStanding } from '../../lastWordStanding/plugin.js';
import { createPlayerStore } from '../stores/player-store.js';
import { createSessionStore } from '../stores/session-store.js';
import { clearCustomCategories } from '../stores/categories.js';

/**
 * Create a fresh copy of a game, as the server does when the Game Master goes back
 * to the menu or switches games.
 * @param gamePlugin Plugin whose factory creates the game.
 * @returns New game instance.
 */
function freshGame(gamePlugin: GamePlugin): BaseGame {
  return gamePlugin.definition.factory({
    clientGraceMs: 0,
    onStateChange: () => {},
    playerStore: createPlayerStore(),
    sessionStore: createSessionStore(),
  });
}

/**
 * Read the categories a game offers.
 * @param game Game instance.
 * @returns Category names.
 */
function categoriesOf(game: BaseGame): string[] {
  return (game.getState() as { settings: { categories: string[] } }).settings.categories;
}

describe('custom categories', () => {
  it('are kept when a game is replaced by a fresh copy', () => {
    freshGame(multicat).addCategory!('Custom: Board games');

    expect(categoriesOf(freshGame(multicat))).toContain('Custom: Board games');
  });

  it('are offered in every category game for the rest of the session', () => {
    freshGame(alphabetRace).addCategory!('Custom: Volcanoes');

    for (const gamePlugin of [multicat, quickFire, alphabetRace, lastWordStanding]) {
      expect(categoriesOf(freshGame(gamePlugin))).toContain('Custom: Volcanoes');
    }
  });

  it('are dropped when the session resets, keeping the built-in ones', () => {
    const builtIn = categoriesOf(freshGame(multicat)).slice();
    freshGame(multicat).addCategory!('Custom: Snacks');

    clearCustomCategories();

    expect(categoriesOf(freshGame(multicat))).toEqual(builtIn.filter((c) => !c.startsWith('Custom:')));
    expect(categoriesOf(freshGame(multicat))).not.toContain('Custom: Snacks');
  });
});
