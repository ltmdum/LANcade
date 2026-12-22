import path from 'node:path';
import { describe, it, expect } from 'vitest';
import type { GamesResponse } from '@lancade/shared';
import { fixtureDir, get, runServerToExit, startServer } from '../harness/index.js';
import { EVERY_GAME, gamesConfig } from './games-config.js';

/** Each config the server refuses to start with, and the error it exits with. */
const BROKEN_CONFIGS: [string, string, string][] = [
  ['broken JSON', '{ games: ', 'Invalid JSON in games.config.json'],
  ['no object', 'null', 'games.config.json must be an object'],
  ['no games array', '{ "games": "quickfire" }', 'games.config.json must have a "games" array'],
  ['a game that is a string', '{ "games": ["quickfire"] }', 'must be an object with "id" field'],
  ['a game that is null', '{ "games": [null] }', 'must be an object with "id" field'],
  ['a game with no id', '{ "games": [{ "displayName": "Quick Fire" }] }', 'missing or invalid "id" field'],
  ['a game whose id is not a string', '{ "games": [{ "id": 123 }] }', 'missing or invalid "id" field'],
  [
    'a game it does not know',
    '{ "games": [{ "id": "quickfire" }, { "id": "chess" }] }',
    `Unknown game(s) in games.config.json: chess. Available games: ${EVERY_GAME.map((game) => game.id).join(', ')}`,
  ],
  ['no games', '{ "games": [] }', 'No games enabled in games.config.json'],
];

describe('games config', () => {
  it('offers the games in the file GAMES_CONFIG_PATH names, by their own names', async () => {
    const config = { games: [{ id: 'quickfire', displayName: 'Quick Fire' }, { id: 'telepathy' }] };
    const server = await startServer({ GAMES_CONFIG_PATH: gamesConfig(config) });

    const { body } = await get<GamesResponse>(server, `/api/games?key=${server.playerKey}`);

    expect(body.games).toEqual([
      { id: 'quickfire', name: 'Category Clash: Quick Fire' },
      { id: 'telepathy', name: 'Telepathy' },
    ]);
  });

  it("falls back to the project's own config, with a warning, when GAMES_CONFIG_PATH names no file", async () => {
    const server = await startServer({ GAMES_CONFIG_PATH: path.join(fixtureDir({}), 'games.config.json') });

    const { body } = await get<GamesResponse>(server, `/api/games?key=${server.playerKey}`);

    expect(body.games).toEqual(EVERY_GAME);
    expect(server.stderr()).toContain('GAMES_CONFIG_PATH set but file not found');
  });

  it.each(BROKEN_CONFIGS)('refuses to start with %s in the config, saying why', async (_config, text, error) => {
    const exit = await runServerToExit({ GAMES_CONFIG_PATH: gamesConfig(text) });

    expect(exit.code).not.toBe(0);
    expect(exit.stderr).toContain(error);
    expect(exit.stdout).not.toMatch(/Listening on|Player URL:|Game Master URL:/);
  });
});
