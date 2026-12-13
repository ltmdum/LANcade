import { useState } from 'react';
import { Wheel, type WheelColumnProps } from './Wheel';
import { rowValue, SHORTEST_TIME_SECONDS, type OptionRow } from './gameOptions';
import './Wheel.css';

/** What changing each kind of row does. */
export interface OptionHandlers {
  onTime: (key: string, seconds: number) => void;
  onChoice: (key: string, value: number) => void;
  onSwitch: (key: string, on: boolean) => void;
  onCategories: () => void;
}

interface OptionRowsProps extends OptionHandlers {
  /** The heading over the rows, naming the game they're for. */
  title: string;
  rows: OptionRow[];
}

const MINUTES = Array.from({ length: 11 }, (_, minutes) => ({ value: minutes, label: String(minutes) }));
const SECONDS = Array.from({ length: 12 }, (_, step) => ({ value: step * 5, label: String(step * 5).padStart(2, '0') }));

/**
 * The wheel columns for a time: minutes 0–10 and seconds in steps of 5, never below the shortest time.
 * @param seconds The time now, in seconds.
 * @param onChange Called with the new time in seconds.
 * @returns The two columns.
 */
export function timeColumns(seconds: number, onChange: (seconds: number) => void): WheelColumnProps[] {
  const minutes = Math.min(10, Math.floor(seconds / 60));
  const rest = (Math.round((seconds % 60) / 5) * 5) % 60;
  const set = (m: number, s: number) => onChange(Math.max(SHORTEST_TIME_SECONDS, m * 60 + s));
  return [
    { label: 'Minutes', unit: 'min', choices: MINUTES, value: minutes, onChange: (m) => set(m, rest) },
    { label: 'Seconds', unit: 'sec', choices: SECONDS, value: rest, onChange: (s) => set(minutes, s) },
  ];
}

/**
 * The wheel that opens under a row, for times and choices.
 * @param props The row and the handlers.
 * @returns Wheel element, or nothing for rows without one.
 */
function RowWheel({ row, onTime, onChoice }: { row: OptionRow } & Pick<OptionHandlers, 'onTime' | 'onChoice'>) {
  if (row.kind === 'time') return <Wheel columns={timeColumns(row.seconds, (seconds) => onTime(row.key, seconds))} />;
  if (row.kind === 'choice') {
    return <Wheel columns={[{ label: row.label, choices: row.choices, value: row.value, onChange: (value) => onChoice(row.key, value) }]} />;
  }
  return null;
}

/**
 * A switch row, with the line saying what it does.
 * @param props The row and what flipping it does.
 * @returns Switch row element.
 */
function SwitchRow({ row, onSwitch }: { row: Extract<OptionRow, { kind: 'switch' }>; onSwitch: OptionHandlers['onSwitch'] }) {
  return (
    <label className="lobby-switch-row">
      <span>
        <span>{row.label}</span>
        <span className="lobby-sub">{row.help}</span>
      </span>
      <input type="checkbox" className="lobby-switch" checked={row.on} onChange={(event) => onSwitch(row.key, event.target.checked)} />
    </label>
  );
}

/**
 * The next game's options as a list of rows, under the lobby's game cards. Times and choices open a
 * wheel under their row; categories open their own screen; switches flip in place.
 * @param props The heading, the game's rows, and what changing them does.
 * @returns Option rows element, or nothing for a game without options.
 */
export function OptionRows({ title, rows, ...handlers }: OptionRowsProps) {
  const [open, setOpen] = useState<string | null>(null);
  const listed = rows.filter((row) => row.kind !== 'switch');
  const switches = rows.filter((row): row is Extract<OptionRow, { kind: 'switch' }> => row.kind === 'switch');
  if (rows.length === 0) return null;

  return (
    <div className="lobby-options" role="group" aria-label={title}>
      <h3 className="lobby-label">{title}</h3>
      {listed.length > 0 && (
        <div className="lobby-card lobby-rows">
          {listed.map((row) => {
            const key = row.kind === 'categories' ? 'categories' : row.key;
            const isOpen = open === key;
            const tap = row.kind === 'categories' ? handlers.onCategories : () => setOpen(isOpen ? null : key);
            return (
              <div key={key}>
                <button type="button" className="lobby-option-row" aria-expanded={row.kind === 'categories' ? undefined : isOpen} onClick={tap}>
                  <span>{row.label}</span>
                  <span className={isOpen ? 'lobby-option-value lobby-option-value-open' : 'lobby-option-value'}>{rowValue(row)}</span>
                </button>
                {isOpen && <RowWheel row={row} onTime={handlers.onTime} onChoice={handlers.onChoice} />}
              </div>
            );
          })}
        </div>
      )}
      {switches.map((row) => <SwitchRow key={row.key} row={row} onSwitch={handlers.onSwitch} />)}
    </div>
  );
}
