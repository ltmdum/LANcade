import type { CategorySettings } from '@lancade/shared';
import type { GamePluginConfig } from '../../../plugins/types';
import type { RoundTimer } from '../../hooks/useRoundTimer';
import { Sheet } from '../Sheet';
import { DurationSelector } from '../DurationSelector';
import { CategorySelector } from '../CategorySelector';
import { GameSettingsPanel } from '../GameSettingsPanel';

interface OptionsSheetProps {
  config: GamePluginConfig;
  settings?: CategorySettings;
  gameSettings: Record<string, number>;
  timer: RoundTimer;
  noRepeatWords: boolean;
  onNoRepeatWordsChange: (blocked: boolean) => void;
  accessKey: string;
  onUnauthorized: () => void;
  onClose: () => void;
}

/**
 * The next game's options: round length, categories, game settings and No repeat words.
 * @param props The game, its current options, and how to change them.
 * @returns Options sheet element.
 */
export function OptionsSheet({ config, settings, gameSettings, timer, noRepeatWords, onNoRepeatWordsChange, accessKey, onUnauthorized, onClose }: OptionsSheetProps) {
  return (
    <Sheet label={`${config.name} options`} onClose={onClose}>
      <b className="lobby-sheet-title">{config.name} options</b>
      {!config.hideTimer && (
        <div className="lobby-card lobby-form">
          <span>{config.roundControlTitle}</span>
          <DurationSelector minutes={String(timer.minutes).padStart(2, '0')} seconds={String(timer.seconds).padStart(2, '0')}
            onChange={(m, s) => timer.set(Number(m), Number(s))} />
        </div>
      )}
      {!!settings?.categories.length && (
        <CategorySelector categories={settings.categories} selectedCategory={settings.selectedCategory}
          selectedCategories={settings.selectedCategories} categoryMode={settings.categoryMode}
          accessKey={accessKey} onUnauthorized={onUnauthorized} />
      )}
      {config.gameSettings && (
        <GameSettingsPanel controls={config.gameSettings} values={gameSettings} accessKey={accessKey} onUnauthorized={onUnauthorized} />
      )}
      {config.sharesWordPool && (
        <label className="lobby-switch-row">
          <span>
            <span>No repeat words</span>
            <span className="lobby-sub">Words from earlier games can't be used again</span>
          </span>
          <input type="checkbox" className="lobby-switch" checked={noRepeatWords} onChange={(event) => onNoRepeatWordsChange(event.target.checked)} />
        </label>
      )}
      <button type="button" className="lobby-primary" onClick={onClose}>Done</button>
    </Sheet>
  );
}
