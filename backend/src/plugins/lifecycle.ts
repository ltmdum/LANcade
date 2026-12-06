import type { BaseGame } from './types.js';

/**
 * Whether the Game Master may switch to a different game: only before the current
 * game starts or once it is complete. While it is underway, the Game Master must
 * end it first.
 * @param game The current game, or null if none has been chosen.
 * @returns True in the lobby or complete stage, or with no game.
 */
export function canSwitchGames(game: Pick<BaseGame, 'getLifecycleStage'> | null): boolean {
  if (!game) return true;
  const stage = game.getLifecycleStage();
  return stage === 'lobby' || stage === 'complete';
}
