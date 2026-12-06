import type { LifecycleStage } from '@lancade/shared';
import type { EjectConfirmation } from '../components/PlayerList';

/** The state of the game that decides what an ejection would end. */
interface EjectionContext {
  stage: LifecycleStage;
  playerCount: number;
  waitingCount: number;
  /** Fewest players the game can be played with. */
  minPlayers: number;
  /** Whether this game ends its round when a player is ejected from it. */
  ejectingEndsRound: boolean;
}

/**
 * What ejecting a player from a game that is underway will end, matching the
 * server's rule: the game ends if too few players are left, but waiting
 * players count once the round is over.
 * @param context The state of the game.
 * @returns The consequence to warn about, if any.
 */
function consequence(context: EjectionContext): string | undefined {
  const { stage, playerCount, waitingCount, minPlayers, ejectingEndsRound } = context;
  const left = playerCount - 1;
  if (left + waitingCount < minPlayers) return 'will end the game';
  if (stage !== 'playing') return undefined;
  if (ejectingEndsRound) return 'will end the round';
  return left < minPlayers ? 'may end the game' : undefined;
}

/**
 * What to ask the Game Master before they eject someone while a game is underway.
 * @param context The state of the game.
 * @returns The confirmation for a player's name, or undefined to eject without asking.
 */
export function ejectConfirmation(context: EjectionContext): ((name: string) => EjectConfirmation) | undefined {
  const ends = consequence(context);
  if (!ends && context.stage !== 'playing') return undefined;
  return (name) => ({
    title: `Eject ${name}?`,
    message: ends && `Ejecting ${name} ${ends}.`,
  });
}
