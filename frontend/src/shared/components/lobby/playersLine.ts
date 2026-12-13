import type { GameCatalogueEntry } from '@lancade/shared';
import { whoFor } from '../GameExplainer';

/**
 * Who a game is for, in a few words.
 * @param game The game.
 * @param playerCount How many players are here.
 * @returns e.g. "2+ players · Medals", or "Needs 3+ players" when there aren't enough.
 */
export function playersLine(game: GameCatalogueEntry, playerCount: number): string {
  if (playerCount < game.minPlayers) return `Needs ${game.minPlayers}+ players`;
  return whoFor(game);
}
