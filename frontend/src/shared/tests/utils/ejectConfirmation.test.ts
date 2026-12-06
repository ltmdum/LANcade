import { describe, it, expect } from 'vitest';
import { ejectConfirmation } from '../../utils/ejectConfirmation';

const ENOUGH = { stage: 'playing', playerCount: 4, waitingCount: 0, minPlayers: 3, ejectingEndsRound: false } as const;

/**
 * The warning shown when ejecting Dave.
 * @param changes What differs from a round with a player to spare.
 * @returns The warning, if any.
 */
function warning(changes: Partial<Parameters<typeof ejectConfirmation>[0]>) {
  return ejectConfirmation({ ...ENOUGH, ...changes })?.('Dave').message;
}

describe('ejectConfirmation', () => {
  it('asks mid-round, without a warning when the game carries on', () => {
    expect(ejectConfirmation(ENOUGH)?.('Dave')).toEqual({ title: 'Eject Dave?', message: undefined });
  });

  it('does not ask between rounds when enough players are left', () => {
    expect(ejectConfirmation({ ...ENOUGH, stage: 'between-rounds' })).toBeUndefined();
  });

  it('warns when the round will end', () => {
    expect(warning({ ejectingEndsRound: true })).toBe('Ejecting Dave will end the round.');
  });

  it('warns when too few players would be left, mid-round and between rounds', () => {
    expect(warning({ playerCount: 3 })).toBe('Ejecting Dave will end the game.');
    expect(warning({ playerCount: 3, ejectingEndsRound: true })).toBe('Ejecting Dave will end the game.');
    expect(warning({ playerCount: 3, stage: 'between-rounds' })).toBe('Ejecting Dave will end the game.');
  });

  it('counts waiting players when the round will end, since they join next', () => {
    expect(warning({ playerCount: 3, waitingCount: 1, ejectingEndsRound: true })).toBe('Ejecting Dave will end the round.');
  });

  it('says the game may end when that depends on whether the round can finish first', () => {
    expect(warning({ playerCount: 3, waitingCount: 1 })).toBe('Ejecting Dave may end the game.');
  });
});
