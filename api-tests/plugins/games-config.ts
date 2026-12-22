import path from 'node:path';
import { fixtureDir } from '../harness/index.js';

/** Every game the server has, as `GET /api/games` names them, in the order it lists them. */
export const EVERY_GAME = [
  { id: 'telepathy', name: 'Telepathy' },
  { id: 'quickfire', name: 'Category Clash: Quick Fire' },
  { id: 'multicat', name: 'Category Clash: Multicat' },
  { id: 'lastwordstanding', name: 'Last Word Standing' },
  { id: 'fiveletterword', name: '5 Letter Word' },
  { id: 'mindmatch', name: 'Mind Match' },
  { id: 'alphabetrace', name: 'Alphabet Race' },
  { id: 'undercoveragent', name: 'Undercover Agent' },
  { id: 'doublebluff', name: 'Undercover Agent: Double Bluff' },
  { id: 'tradingexchange', name: 'Trading Exchange' },
  { id: 'ninedash', name: 'Nine Dash' },
];

/**
 * Write a games config for one test.
 * @param config The config, or the file's exact text.
 * @returns The file's path, to pass as `GAMES_CONFIG_PATH`.
 */
export function gamesConfig(config: object | string): string {
  const text = typeof config === 'string' ? config : JSON.stringify(config);
  return path.join(fixtureDir({ 'games.config.json': text }), 'games.config.json');
}
