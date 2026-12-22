import { awardMedals, type MedalTally } from '@lancade/shared';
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

  /**
   * Move a player's medals to their new name. Medals are kept by name, so
   * this keeps them with a player who changes their name. Players can't take
   * a name that already has medals, so nothing is under the new name.
   * @param from The player's old name.
   * @param to The player's new name.
   */
  rename(from: string, to: string): void;

  /**
   * Whether anyone has medals under this name, ignoring case.
   * @param name Player name.
   * @returns True if the name has medals.
   */
  hasMedals(name: string): boolean;
}

/**
 * Merge multiple medal tallies into a single cumulative tally.
 * @param tallies The tallies to add up.
 * @returns Each name's medals summed across the tallies.
 */
export function mergeMedalTallies(...tallies: MedalTally[]): MedalTally {
  const merged: MedalTally = {};
  for (const tally of tallies) {
    for (const [name, medals] of Object.entries(tally)) {
      if (!merged[name]) merged[name] = { gold: 0, silver: 0, bronze: 0, total: 0 };
      merged[name].gold += medals.gold;
      merged[name].silver += medals.silver;
      merged[name].bronze += medals.bronze;
      merged[name].total += medals.total;
    }
  }
  return merged;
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

  function rename(from: string, to: string): void {
    const tally = sessionStore.get<MedalTally>(MEDAL_TALLY_KEY);
    if (!tally?.[from]) return;
    const { [from]: moved, ...rest } = tally;
    sessionStore.set(MEDAL_TALLY_KEY, mergeMedalTallies(rest, { [to]: moved }));
  }

  function hasMedals(name: string): boolean {
    const lower = name.toLowerCase();
    return Object.keys(sessionStore.get<MedalTally>(MEDAL_TALLY_KEY) || {}).some((key) => key.toLowerCase() === lower);
  }

  return { record, rename, hasMedals };
}
