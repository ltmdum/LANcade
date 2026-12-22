import { describe, it, expect } from 'vitest';
import { awardMedals, buildPodiumFromScores, type MedalTally } from '@lancade/shared';
import medalCases from '@lancade/shared/medal-cases.json';

describe('buildPodiumFromScores', () => {
  it('returns empty podium for no scores', () => {
    const { podium, playerCount } = buildPodiumFromScores([]);
    expect(podium).toEqual([]);
    expect(playerCount).toBe(0);
  });

  it('includes players with score of 0', () => {
    const { podium, playerCount } = buildPodiumFromScores([
      ['Alice', 10],
      ['Bob', 0],
      ['Charlie', 5],
    ]);
    expect(playerCount).toBe(3);
    expect(podium).toEqual([['Alice'], ['Charlie'], ['Bob']]);
  });

  it('includes players with negative scores', () => {
    const { podium } = buildPodiumFromScores([
      ['Alice', 10],
      ['Bob', -3],
    ]);
    expect(podium).toEqual([['Alice'], ['Bob']]);
  });

  it('groups tied scores together', () => {
    const { podium } = buildPodiumFromScores([
      ['Alice', 10],
      ['Bob', 10],
      ['Charlie', 5],
    ]);
    expect(podium).toEqual([['Alice', 'Bob'], ['Charlie']]);
  });

  it('returns at most 3 groups', () => {
    const { podium } = buildPodiumFromScores([
      ['Alice', 30],
      ['Bob', 20],
      ['Charlie', 20],
      ['Dave', 10],
      ['Eve', 5],
    ]);
    expect(podium.length).toBe(3);
    expect(podium[0]).toEqual(['Alice']);
    expect(podium[1]).toEqual(['Bob', 'Charlie']);
    expect(podium[2]).toEqual(['Dave']);
  });

  it('handles single player', () => {
    const { podium, playerCount } = buildPodiumFromScores([['Alice', 10]]);
    expect(podium).toEqual([['Alice']]);
    expect(playerCount).toBe(1);
  });

  it('handles all tied scores', () => {
    const { podium } = buildPodiumFromScores([
      ['Alice', 5],
      ['Bob', 5],
      ['Charlie', 5],
    ]);
    expect(podium).toEqual([['Alice', 'Bob', 'Charlie']]);
  });
});

/**
 * Build the tally awardMedals should return from a medal case's winners.
 * @param medals The names that win each medal.
 * @returns One medal for each named player.
 */
function tallyOf(medals: Record<'gold' | 'silver' | 'bronze', string[]>): MedalTally {
  const tally: MedalTally = {};
  for (const [medal, names] of Object.entries(medals)) {
    for (const name of names) {
      tally[name] = { gold: 0, silver: 0, bronze: 0, total: 1, [medal]: 1 };
    }
  }
  return tally;
}

describe('awardMedals', () => {
  it.each(medalCases)('$name', ({ podium, playerCount, medals }) => {
    expect(awardMedals(podium, playerCount)).toEqual(tallyOf(medals));
  });
});
