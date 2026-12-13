import { afterEach, describe, it, expect } from 'vitest';
import type { GameState } from '@lancade/shared';
import { gamePluginRegistry } from '../registry';
import type { GamePlugin } from '../types';

/**
 * A plugin that renders only the states it's told to.
 * @param id The game's ID.
 * @param renders Whether it can render the state it's given.
 * @returns The plugin.
 */
const plugin = (id: string, renders = true): GamePlugin => ({
  config: { id, name: id, slogan: `${id} slogan` },
  canRender: () => renders,
  getHeaderCategory: () => '',
  render: () => null,
});
const state = {} as GameState;

afterEach(() => gamePluginRegistry.clear());

describe('gamePluginRegistry', () => {
  it('finds each registered game, its config, and every game', () => {
    const quickFire = plugin('quickfire');
    gamePluginRegistry.register(quickFire);
    gamePluginRegistry.register(plugin('telepathy'));
    expect(gamePluginRegistry.getPlugin('quickfire')).toBe(quickFire);
    expect(gamePluginRegistry.getConfig('quickfire')).toBe(quickFire.config);
    expect(gamePluginRegistry.getAllIds()).toEqual(['quickfire', 'telepathy']);
    expect(gamePluginRegistry.getAllConfigs().map((config) => config.slogan)).toEqual(['quickfire slogan', 'telepathy slogan']);
  });

  it('knows nothing of a game that was never registered', () => {
    expect(gamePluginRegistry.getPlugin('chess')).toBeUndefined();
    expect(gamePluginRegistry.getConfig('chess')).toBeUndefined();
    expect(gamePluginRegistry.findPluginForState(state, 'chess')).toBeUndefined();
  });

  it('finds the plugin for a state only when it can render it', () => {
    gamePluginRegistry.register(plugin('quickfire'));
    gamePluginRegistry.register(plugin('telepathy', false));
    expect(gamePluginRegistry.findPluginForState(state, 'quickfire')?.config.id).toBe('quickfire');
    expect(gamePluginRegistry.findPluginForState(state, 'telepathy')).toBeUndefined();
  });

  it('refuses to register the same game twice', () => {
    gamePluginRegistry.register(plugin('quickfire'));
    expect(() => gamePluginRegistry.register(plugin('quickfire'))).toThrow('Game plugin "quickfire" is already registered');
  });
});
