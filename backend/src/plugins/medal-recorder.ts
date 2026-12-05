import { awardMedals, mergeMedalTallies, type MedalTally } from '@lancade/shared';
import type { SessionStore } from '../shared/stores/session-store.js';
import type { BaseGame } from './types.js';

/** Session store key for the medal tally shared by every game in a session. */
export const MEDAL_TALLY_KEY = 'olympics:tally';

/**
 * Adds each finished game's medals to the session's medal tally, once per
 * finish. Ejecting or renaming a player on the results screen changes the
 * podium but never awards or takes back medals.
 */
export interface MedalRecorder {
  /**
   * Add the game's medals to the tally if it has just become complete. Call
   * this whenever the game changes; it does nothing otherwise.
   * @param game The current game.
   */
  record(game: BaseGame): void;
}

/**
 * Create the medal recorder for a server session.
 * @param sessionStore The session store that holds the medal tally.
 * @returns Medal recorder.
 */
export function createMedalRecorder(sessionStore: SessionStore): MedalRecorder {
  let awarded = false;

  function record(game: BaseGame): void {
    if (game.getLifecycleStage() !== 'complete') {
      awarded = false;
      return;
    }
    if (awarded) return;
    const result = game.getOlympicsResult?.();
    if (!result) return;
    awarded = true;
    const newMedals = awardMedals(result.podium, result.playerCount);
    const existing = sessionStore.get<MedalTally>(MEDAL_TALLY_KEY) || {};
    sessionStore.set(MEDAL_TALLY_KEY, mergeMedalTallies(existing, newMedals));
  }

  return { record };
}
