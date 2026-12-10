import { describe, it, expect } from 'vitest';
import { buildOptionRows, pickedCategories, rowValue, summariseForPlayers, summariseOptions, NO_REPEAT_WORDS, ROUND_TIMER, type OptionSources } from '../../../components/lobby/gameOptions';
import type { GamePluginConfig } from '../../../../plugins/types';

const base: GamePluginConfig = { id: 'g', name: 'G', slogan: '' };

/**
 * Build rows from a config, with these sources changed.
 * @param config Config fields to change.
 * @param sources Sources to change.
 */
function rows(config: Partial<GamePluginConfig>, sources: Partial<OptionSources> = {}) {
  return buildOptionRows({ config: { ...base, ...config }, gameSettings: {}, timerSeconds: 90, noRepeatWords: true, ...sources });
}

describe('buildOptionRows', () => {
  it('starts with the round timer, under its plain-English label', () => {
    expect(rows({ timerLabel: 'Time per turn' })[0]).toEqual({ kind: 'time', key: ROUND_TIMER, label: 'Time per turn', seconds: 90, multiplier: 1 });
  });

  it('calls the timer "Time per round" when the game gives no label', () => {
    expect(rows({})[0]).toMatchObject({ label: 'Time per round' });
  });

  it('leaves out the timer for games without one', () => {
    expect(rows({ hideTimer: true })).toEqual([]);
  });

  it('shows the category, or every picked category', () => {
    expect(rows({ hideTimer: true }, { settings: { categories: ['Animals', 'Bands'], selectedCategory: 'Bands' } }))
      .toEqual([{ kind: 'categories', label: 'Category', value: 'Bands' }]);
    expect(rows({ hideTimer: true }, { settings: { categories: ['Animals', 'Bands', 'Cars'], selectedCategory: '', selectedCategories: ['Animals', 'Cars'], categoryMode: 'multi' } }))
      .toEqual([{ kind: 'categories', label: 'Categories', value: 'Animals, Cars' }]);
  });

  it("turns the game's settings into rows, using the server's values or the defaults", () => {
    const result = rows({
      hideTimer: true,
      gameSettings: [
        { key: 'winningScore', label: 'Points to win', type: 'select', options: [{ label: '25 points', value: 25 }, { label: '30 points', value: 30 }], defaultValue: 25 },
        { key: 'hardMode', label: 'Hard mode', type: 'switch', help: 'Green letters stay', defaultValue: 0 },
        { key: 'grace', label: 'Time to finish', type: 'duration', defaultMinutes: '01', defaultSeconds: '00' },
        { key: 'graceMs', label: 'Time in ms', type: 'duration', valueMultiplier: 1000 },
      ],
    }, { gameSettings: { winningScore: 30, graceMs: 45000 } });
    expect(result).toEqual([
      { kind: 'choice', key: 'winningScore', label: 'Points to win', value: 30, choices: [{ label: '25 points', value: 25 }, { label: '30 points', value: 30 }] },
      { kind: 'switch', key: 'hardMode', label: 'Hard mode', help: 'Green letters stay', on: false },
      { kind: 'time', key: 'grace', label: 'Time to finish', seconds: 60, multiplier: 1 },
      { kind: 'time', key: 'graceMs', label: 'Time in ms', seconds: 45, multiplier: 1000 },
    ]);
  });

  it('ends with No repeat words for games that share the word pool', () => {
    expect(rows({ hideTimer: true, sharesWordPool: true }, { noRepeatWords: false })).toEqual([
      { kind: 'switch', key: NO_REPEAT_WORDS, label: 'No repeat words', help: "Words from earlier games can't be used again", on: false },
    ]);
  });
});

describe('rowValue', () => {
  it('shows times as m:ss, choices by their label, and switches as On or Off', () => {
    expect(rowValue({ kind: 'time', key: 't', label: 'T', seconds: 65, multiplier: 1 })).toBe('1:05');
    expect(rowValue({ kind: 'choice', key: 'c', label: 'C', value: 3, choices: [{ label: '3 cards', value: 3 }] })).toBe('3 cards');
    expect(rowValue({ kind: 'choice', key: 'c', label: 'C', value: 7, choices: [] })).toBe('7');
    expect(rowValue({ kind: 'switch', key: 's', label: 'S', help: '', on: true })).toBe('On');
    expect(rowValue({ kind: 'switch', key: 's', label: 'S', help: '', on: false })).toBe('Off');
  });
});

describe('summariseOptions', () => {
  it('sums up the timer, categories and settings in one line', () => {
    const summary = summariseOptions(rows({
      sharesWordPool: true,
      gameSettings: [{ key: 'winningScore', label: 'Points to win', type: 'select', options: [{ label: '25 points', value: 25 }], defaultValue: 25 }],
    }, { settings: { categories: ['Animals'], selectedCategory: 'Animals' } }));
    expect(summary).toBe('1:30 · Animals · Points to win: 25 points');
  });

  it('mentions a switch only when it is on', () => {
    const config = { hideTimer: true, gameSettings: [{ key: 'hardMode', label: 'Hard mode', type: 'switch' as const, help: '', defaultValue: 0 as const }] };
    expect(summariseOptions(rows(config))).toBe('');
    expect(summariseOptions(rows(config, { gameSettings: { hardMode: 1 } }))).toBe('Hard mode on');
  });
});

describe('summariseForPlayers', () => {
  it('sums up everything but the round timer, which only the Game Master knows', () => {
    const config = {
      ...base,
      gameSettings: [{ key: 'winningScore', label: 'Points to win', type: 'select' as const, options: [{ label: '25 points', value: 25 }], defaultValue: 25 }],
    };
    expect(summariseForPlayers(config, { categories: ['Animals'], selectedCategory: 'Animals' }, {})).toBe('Animals · Points to win: 25 points');
  });

  it('keeps a game setting that is a time', () => {
    const config = { ...base, gameSettings: [{ key: 'clueTime', label: 'Clue time', type: 'duration' as const, defaultSeconds: '45' }] };
    expect(summariseForPlayers(config, undefined, {})).toBe('Clue time: 0:45');
  });

  it('says nothing before a game is chosen', () => {
    expect(summariseForPlayers(undefined, undefined, {})).toBe('');
  });

  it('leaves out the categories of a game with several, which players open on their own', () => {
    const settings = { categories: ['Animals', 'Bands'], selectedCategory: '', selectedCategories: ['Bands', 'Animals'], categoryMode: 'multi' as const };
    expect(summariseForPlayers(base, settings, {})).toBe('');
  });
});

describe('pickedCategories', () => {
  it("lists a game's several categories alphabetically", () => {
    expect(pickedCategories({ categories: [], selectedCategory: '', selectedCategories: ['Bands', '6 Letter Words', 'animals'], categoryMode: 'multi' }))
      .toEqual(['animals', 'Bands', '6 Letter Words']);
  });

  it('lists none for a game with one category, or none at all', () => {
    expect(pickedCategories({ categories: ['Animals'], selectedCategory: 'Animals' })).toEqual([]);
    expect(pickedCategories(undefined)).toEqual([]);
  });
});
