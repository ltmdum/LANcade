// Multicat's own helpers, for its API-suite file, and exported for the 10-phone test's scripted
// players (LANcade#79). The moves the Category Clash games share are in ../categoryclashshared/helpers.ts.
import type { CategoryClashRoundState } from '@lancade/shared';
import type { PlayerWord } from '../categoryclashshared/helpers.js';

/**
 * A word from each player for each of the round's categories, made from its letter. The round's
 * start time in each word keeps it apart from the words of earlier rounds in the session.
 * @param round The round, as it begins.
 * @param playerIds The players, in the order they give their words.
 * @returns The words: each player's, a category at a time.
 */
export function everyCategory(round: CategoryClashRoundState, playerIds: string[]): PlayerWord[] {
  return playerIds.flatMap((playerId, player) => round.categories.map((category, index): PlayerWord => (
    [playerId, `${round.letter}${round.startedAt}-${player}-${index}`, category]
  )));
}
