import type { MedalCounts } from '@lancade/shared';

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
