import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, describe, it, expect, vi } from 'vitest';
import { initializeGames, loadGamesConfig } from '../config.js';

/**
 * Point the server at a games config holding the given text.
 * @param text The file's contents.
 */
function useConfig(text: string): void {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'games-config-')), 'games.config.json');
  fs.writeFileSync(file, text);
  vi.stubEnv('GAMES_CONFIG_PATH', file);
}

afterEach(() => vi.unstubAllEnvs());

describe('loadGamesConfig', () => {
  it('reads the games from the file GAMES_CONFIG_PATH names', () => {
    useConfig(JSON.stringify({ games: [{ id: 'quickfire', displayName: 'Quick Fire' }, { id: 'telepathy' }] }));
    expect(loadGamesConfig()).toEqual({ games: [{ id: 'quickfire', displayName: 'Quick Fire' }, { id: 'telepathy' }] });
  });

  it("falls back to the project's own config when GAMES_CONFIG_PATH names no file", () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubEnv('GAMES_CONFIG_PATH', path.join(os.tmpdir(), 'no-such-games.config.json'));
    expect(loadGamesConfig().games.length).toBeGreaterThan(0);
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('GAMES_CONFIG_PATH set but file not found'));
  });

  it.each([
    ['{ games: ', 'Invalid JSON in games.config.json'],
    ['null', 'games.config.json must be an object'],
    ['{ "games": "quickfire" }', 'games.config.json must have a "games" array'],
  ])('rejects a broken config (%s)', (text, message) => {
    useConfig(text);
    expect(() => loadGamesConfig()).toThrow(message);
  });
});

describe('initializeGames', () => {
  it('enables the configured games', () => {
    useConfig(JSON.stringify({ games: [{ id: 'quickfire' }] }));
    expect(() => initializeGames()).not.toThrow();
  });

  it('names any game it does not know, and the games it does', () => {
    useConfig(JSON.stringify({ games: [{ id: 'quickfire' }, { id: 'chess' }] }));
    expect(() => initializeGames()).toThrow(/Unknown game\(s\) in games.config.json: chess\. Available games: .*quickfire/);
  });

  it('needs at least one game', () => {
    useConfig(JSON.stringify({ games: [] }));
    expect(() => initializeGames()).toThrow('No games enabled in games.config.json');
  });
});
