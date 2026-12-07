import type { CategorySettings } from '@lancade/shared';
import type { GamePluginConfig, GameSettingControl } from '../../../plugins/types';
import { formatRoundTime } from '../../hooks/useRoundTimer';

/**
 * Show one game setting's current value the short way.
 * @param control The setting.
 * @param value Its value, or undefined for the default.
 * @returns The value as shown in the summary.
 */
function settingValue(control: GameSettingControl, value: number | undefined): string {
  if (control.type === 'select') {
    const current = value ?? control.defaultValue;
    return `${control.label}: ${control.options.find((option) => option.value === current)?.label ?? current}`;
  }
  const totalSeconds = value === undefined
    ? Number(control.defaultMinutes ?? 0) * 60 + Number(control.defaultSeconds ?? 30)
    : value / (control.valueMultiplier ?? 1);
  return `${control.label}: ${formatRoundTime(Math.floor(totalSeconds / 60), totalSeconds % 60)}`;
}

/**
 * Sum up the next game's options in one line, e.g. "1:30 · Animals, Bands".
 * @param config The game's plugin config.
 * @param settings The category settings, for games with categories.
 * @param gameSettings The game's settings values.
 * @param timer The round length.
 * @returns The summary, or "" when the game has no options.
 */
export function optionsSummary(
  config: GamePluginConfig,
  settings: CategorySettings | undefined,
  gameSettings: Record<string, number>,
  timer: { minutes: number; seconds: number },
): string {
  const parts: string[] = [];
  if (!config.hideTimer) parts.push(formatRoundTime(timer.minutes, timer.seconds));
  if (settings?.categories.length) {
    parts.push(settings.categoryMode === 'multi' ? (settings.selectedCategories ?? []).join(', ') : settings.selectedCategory);
  }
  for (const control of config.gameSettings ?? []) parts.push(settingValue(control, gameSettings[control.key]));
  return parts.filter(Boolean).join(' · ');
}
