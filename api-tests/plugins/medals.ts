import { expect } from 'vitest';
import type { MedalCounts } from '@lancade/shared';
import { gameMaster, type TestServer } from '../harness/index.js';
import { joinMindMatch } from '../games/mindMatch/helpers.js';

/** Mind Match's lowest target score: a pair that matches in two rounds reaches it. */
const LOWEST_TARGET = 5;

/**
 * A player's medals in the session's tally.
 * @param gold Golds.
 * @param silver Silvers.
 * @param bronze Bronzes.
 * @returns The tally's entry.
 */
export function medals(gold: number, silver: number, bronze: number): MedalCounts {
  return { gold, silver, bronze, total: gold + silver + bronze };
}

/**
 * Join players to Mind Match, a medal game whose outcome the words decide, with
 * the lowest target score so two rounds decide the medals. A pair with the same
 * word scores 3; a word nobody else gave scores nothing.
 * @param server The server.
 * @param names The players' names.
 * @returns Their player IDs, in order.
 */
export async function joinShortMindMatch(server: TestServer, names: string[]): Promise<string[]> {
  const ids = await joinMindMatch(server, names);
  expect((await gameMaster(server, 'settings', { settings: { winningScore: LOWEST_TARGET } })).status).toBe(200);
  return ids;
}
