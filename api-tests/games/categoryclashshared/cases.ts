// For the Category Clash games' API-suite cases only: these move the virtual clock, which the
// 10-phone test's scripted players can't. Their moves are in ./helpers.ts.
import { expect } from 'vitest';
import type { CategoryClashRoundState } from '@lancade/shared';
import { startRound, waitForGame, type EventStream, type TestServer } from '../../harness/index.js';
import { CATEGORY_CLASH_GAMES } from './helpers.js';

/** How long each round lasts unless a case says otherwise. */
export const ROUND_MS = 60_000;

/**
 * Start the chosen game's next round as Game Master, move the clock through the pre-round
 * countdown, and read the round's letter and categories from the stream. Wait past the
 * previous round first, so an earlier round's states can't match.
 * @param server The server.
 * @param events A page's event stream.
 * @param durationMs The round's length.
 * @returns The round as it begins.
 */
export async function beginRound(server: TestServer, events: EventStream, durationMs = ROUND_MS): Promise<CategoryClashRoundState> {
  expect((await startRound(server, durationMs)).status).toBe(200);
  return (await waitForGame(events, CATEGORY_CLASH_GAMES, ({ round }) => round.state === 'active')).round;
}
