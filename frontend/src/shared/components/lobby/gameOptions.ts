import type { CategorySettings } from '@lancade/shared';
import type { GamePluginConfig, GameSettingControl } from '../../../plugins/types';
import { formatRoundTime } from '../../hooks/useRoundTimer';

/** The row key for the round timer, which the lobby keeps rather than the server. */
export const ROUND_TIMER = 'roundTimer';
/** The row key for No repeat words, which is shared by every game with a word pool. */
export const NO_REPEAT_WORDS = 'noRepeatWords';
/** The shortest time any time row can be set to, in seconds. */
export const SHORTEST_TIME_SECONDS = 5;

/** One row in the next game's options. */
export type OptionRow =
  | { kind: 'time'; key: string; label: string; seconds: number; multiplier: number }
  | { kind: 'choice'; key: string; label: string; value: number; choices: { label: string; value: number }[] }
  | { kind: 'categories'; label: string; value: string }
  | { kind: 'switch'; key: string; label: string; help: string; on: boolean };

/** What the rows are built from. */
export interface OptionSources {
  config: GamePluginConfig;
  settings?: CategorySettings;
  gameSettings: Record<string, number>;
  timerSeconds: number;
  noRepeatWords: boolean;
}

/**
 * Turn one game setting into its row.
 * @param control The setting.
 * @param value Its value from the server, or undefined for the default.
 * @returns The row.
 */
function settingRow(control: GameSettingControl, value: number | undefined): OptionRow {
  if (control.type === 'select') {
    return { kind: 'choice', key: control.key, label: control.label, value: value ?? control.defaultValue, choices: control.options };
  }
  if (control.type === 'switch') {
    return { kind: 'switch', key: control.key, label: control.label, help: control.help, on: (value ?? control.defaultValue) === 1 };
  }
  const multiplier = control.valueMultiplier ?? 1;
  const seconds = value === undefined
    ? Number(control.defaultMinutes ?? 0) * 60 + Number(control.defaultSeconds ?? 30)
    : value / multiplier;
  return { kind: 'time', key: control.key, label: control.label, seconds, multiplier };
}

/**
 * Every option the next game has, in the order they're shown: timer, categories, the game's own
 * settings, then No repeat words.
 * @param sources The game's config and the current values.
 * @returns The rows.
 */
export function buildOptionRows({ config, settings, gameSettings, timerSeconds, noRepeatWords }: OptionSources): OptionRow[] {
  const rows: OptionRow[] = [];
  if (!config.hideTimer) {
    rows.push({ kind: 'time', key: ROUND_TIMER, label: config.timerLabel ?? 'Time per round', seconds: timerSeconds, multiplier: 1 });
  }
  if (settings?.categories.length) {
    const multi = settings.categoryMode === 'multi';
    rows.push({ kind: 'categories', label: multi ? 'Categories' : 'Category', value: multi ? (settings.selectedCategories ?? []).join(', ') : settings.selectedCategory });
  }
  for (const control of config.gameSettings ?? []) rows.push(settingRow(control, gameSettings[control.key]));
  if (config.sharesWordPool) {
    rows.push({ kind: 'switch', key: NO_REPEAT_WORDS, label: 'No repeat words', help: "Words from earlier games can't be used again", on: noRepeatWords });
  }
  return rows;
}

/**
 * Show a row's value the short way.
 * @param row The row.
 * @returns e.g. "1:30", "25 points" or "Animals, Bands".
 */
export function rowValue(row: OptionRow): string {
  switch (row.kind) {
    case 'time': return formatRoundTime(Math.floor(row.seconds / 60), row.seconds % 60);
    case 'choice': return row.choices.find((choice) => choice.value === row.value)?.label ?? String(row.value);
    case 'categories': return row.value;
    case 'switch': return row.on ? 'On' : 'Off';
  }
}

/**
 * Sum up the options in one line for the next game card, e.g. "1:30 · Animals, Bands".
 * The round timer and categories speak for themselves; other settings carry their label.
 * Switches only appear when on, and No repeat words never does.
 * @param rows The rows.
 * @returns The summary.
 */
export function summariseOptions(rows: OptionRow[]): string {
  return rows
    .filter((row) => row.kind !== 'switch' || (row.on && row.key !== NO_REPEAT_WORDS))
    .map((row) => {
      if (row.kind === 'categories' || row.key === ROUND_TIMER) return rowValue(row);
      if (row.kind === 'switch') return `${row.label} on`;
      return `${row.label}: ${rowValue(row)}`;
    })
    .filter(Boolean)
    .join(' · ');
}

/**
 * Compare two category names for listing: alphabetical, ignoring case, with names that start
 * with a number (such as "6 Letter Words") after the rest.
 * @param a One name.
 * @param b The other.
 * @returns Negative if a comes first, positive if b does.
 */
export function compareCategories(a: string, b: string): number {
  const startsWithNumber = (name: string) => (/^\d/.test(name) ? 1 : 0);
  return startsWithNumber(a) - startsWithNumber(b) || a.localeCompare(b, undefined, { sensitivity: 'base' });
}

/**
 * A game's several categories, in listing order, for players to open on their own.
 * @param settings The category settings, if the game has categories.
 * @returns The picked categories, or none for a game with one category or none.
 */
export function pickedCategories(settings: CategorySettings | undefined): string[] {
  if (settings?.categoryMode !== 'multi') return [];
  return [...(settings.selectedCategories ?? [])].sort(compareCategories);
}

/**
 * Sum up the options players can know about before the game starts: everything but the round
 * timer, which stays on the Game Master's device until then, and a game's several categories,
 * which players open on their own (see pickedCategories).
 * @param config The game's config, or undefined when no game is chosen.
 * @param settings The categories, if the game has them.
 * @param gameSettings The game's own settings from the server.
 * @returns The summary, e.g. "Animals, Bands · Rounds: 5", or "" when there's nothing to say.
 */
export function summariseForPlayers(config: GamePluginConfig | undefined, settings: CategorySettings | undefined, gameSettings: Record<string, number>): string {
  if (!config) return '';
  const rows = buildOptionRows({ config, settings, gameSettings, timerSeconds: 0, noRepeatWords: false });
  const several = settings?.categoryMode === 'multi';
  return summariseOptions(rows.filter((row) => (row.kind !== 'time' || row.key !== ROUND_TIMER) && !(several && row.kind === 'categories')));
}
