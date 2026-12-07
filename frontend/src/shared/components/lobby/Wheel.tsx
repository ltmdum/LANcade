import { useEffect, useLayoutEffect, useRef } from 'react';

/** One choice on a wheel. */
export interface WheelChoice {
  value: number;
  label: string;
}

/** One column of a wheel, e.g. minutes. */
export interface WheelColumnProps {
  /** What the column is, for screen readers (e.g. "Minutes"). */
  label: string;
  /** A short unit shown beside the selected value (e.g. "min"). */
  unit?: string;
  choices: WheelChoice[];
  value: number;
  onChange: (value: number) => void;
}

/** How long scrolling must stop before the wheel settles on a value. */
export const SETTLE_MS = 120;

/**
 * The choice nearest a scroll position.
 * @param scrollTop How far the column is scrolled.
 * @param rowHeight The height of one choice.
 * @param count How many choices there are.
 * @returns The index of the choice in the middle.
 */
export function choiceAt(scrollTop: number, rowHeight: number, count: number): number {
  if (rowHeight <= 0) return 0;
  return Math.min(count - 1, Math.max(0, Math.round(scrollTop / rowHeight)));
}

/**
 * One scrolling column: scroll or tap to choose.
 * @param props The column's choices, value and what a change does.
 * @returns Column element.
 */
export function WheelColumn({ label, unit, choices, value, onChange }: WheelColumnProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const settleRef = useRef<ReturnType<typeof setTimeout>>();
  const selected = Math.max(0, choices.findIndex((choice) => choice.value === value));

  const rowHeight = () => listRef.current?.querySelector<HTMLElement>('[role="option"]')?.offsetHeight ?? 0;

  useLayoutEffect(() => {
    if (listRef.current) listRef.current.scrollTop = selected * rowHeight();
  }, [selected]);
  useEffect(() => () => clearTimeout(settleRef.current), []);

  function handleScroll() {
    clearTimeout(settleRef.current);
    settleRef.current = setTimeout(() => {
      const list = listRef.current;
      if (!list) return;
      const index = choiceAt(list.scrollTop, rowHeight(), choices.length);
      if (choices[index].value !== value) onChange(choices[index].value);
    }, SETTLE_MS);
  }

  return (
    <div className="wheel-column">
      {unit && <span className="wheel-unit">{unit}</span>}
      <div className="wheel-list" role="listbox" aria-label={label} ref={listRef} onScroll={handleScroll}>
        <span className="wheel-spacer" />
        {choices.map((choice, index) => (
          <div key={choice.value} role="option" aria-selected={index === selected} className="wheel-choice" onClick={() => onChange(choice.value)}>
            {choice.label}
          </div>
        ))}
        <span className="wheel-spacer" />
      </div>
    </div>
  );
}

/**
 * A wheel of one or more columns that opens under its row.
 * @param props The columns.
 * @returns Wheel element.
 */
export function Wheel({ columns }: { columns: WheelColumnProps[] }) {
  return (
    <div className="wheel">
      {columns.map((column) => <WheelColumn key={column.label} {...column} />)}
    </div>
  );
}
