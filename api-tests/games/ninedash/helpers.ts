// Nine Dash's own moves, with the tiles read from the stream, for the API suite's cases, and exported
// for the 10-phone test's scripted players (LANcade#79). It plays as a Category Clash game, so rounds
// are played with ../categoryclashshared/helpers.ts.
import type { CategoryClashRoundState } from '@lancade/shared';

/**
 * A word made from a round's tiles, each used once: the tiles from `start`, in their dealt order.
 * Nine Dash checks only the letters, so any such run is taken.
 * @param round The round, active.
 * @param start The first tile's place in the grid, from 0.
 * @param length How many tiles, at most `9 - start`.
 * @returns The word.
 */
export function tileWord(round: CategoryClashRoundState, start: number, length: number): string {
  return round.letters!.slice(start, start + length).join('');
}
