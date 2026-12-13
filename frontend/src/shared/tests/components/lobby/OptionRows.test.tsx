import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { OptionRows, timeColumns } from '../../../components/lobby/OptionRows';
import type { OptionRow } from '../../../components/lobby/gameOptions';

const rows: OptionRow[] = [
  { kind: 'time', key: 'roundTimer', label: 'Time per round', seconds: 90, multiplier: 1 },
  { kind: 'categories', label: 'Categories', value: 'Animals, Bands' },
  { kind: 'choice', key: 'winningScore', label: 'Points to win', value: 25, choices: [{ label: '25 points', value: 25 }, { label: '30 points', value: 30 }] },
  { kind: 'switch', key: 'noRepeatWords', label: 'No repeat words', help: "Words from earlier games can't be used again", on: true },
];

/**
 * Show the rows with spies for every handler.
 * @returns The handlers.
 */
function renderRows() {
  const handlers = { onTime: vi.fn(), onChoice: vi.fn(), onSwitch: vi.fn(), onCategories: vi.fn() };
  render(<OptionRows title="Quick Fire options" rows={rows} {...handlers} />);
  return handlers;
}

describe('OptionRows', () => {
  it('lists each option with its value', () => {
    renderRows();
    expect(screen.getByRole('group', { name: 'Quick Fire options' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Quick Fire options' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Time per round 1:30' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Categories Animals, Bands' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Points to win 25 points' })).toBeInTheDocument();
  });

  it('opens a time wheel under its row, with minutes and seconds', () => {
    const { onTime } = renderRows();
    fireEvent.click(screen.getByRole('button', { name: 'Time per round 1:30' }));
    expect(screen.getByRole('listbox', { name: 'Minutes' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('option', { name: '45' }));
    expect(onTime).toHaveBeenCalledWith('roundTimer', 105);
  });

  it('opens one wheel at a time, and closes it when its row is tapped again', () => {
    renderRows();
    fireEvent.click(screen.getByRole('button', { name: 'Time per round 1:30' }));
    fireEvent.click(screen.getByRole('button', { name: 'Points to win 25 points' }));
    expect(screen.queryByRole('listbox', { name: 'Minutes' })).toBeNull();
    expect(screen.getByRole('listbox', { name: 'Points to win' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Points to win 25 points' }));
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('changes a choice from its wheel', () => {
    const { onChoice } = renderRows();
    fireEvent.click(screen.getByRole('button', { name: 'Points to win 25 points' }));
    fireEvent.click(screen.getByRole('option', { name: '30 points' }));
    expect(onChoice).toHaveBeenCalledWith('winningScore', 30);
  });

  it('opens the categories screen', () => {
    const { onCategories } = renderRows();
    fireEvent.click(screen.getByRole('button', { name: 'Categories Animals, Bands' }));
    expect(onCategories).toHaveBeenCalled();
  });

  it('flips a switch, with the line saying what it does', () => {
    const { onSwitch } = renderRows();
    expect(screen.getByText("Words from earlier games can't be used again")).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: /No repeat words/ }));
    expect(onSwitch).toHaveBeenCalledWith('noRepeatWords', false);
  });

  it('shows nothing for a game without options', () => {
    const { container } = render(<OptionRows title="Quick Fire options" rows={[]} onTime={vi.fn()} onChoice={vi.fn()} onSwitch={vi.fn()} onCategories={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('timeColumns', () => {
  it('offers minutes 0 to 10 and seconds in steps of 5', () => {
    const [minutes, seconds] = timeColumns(90, () => {});
    expect(minutes.choices.map((choice) => choice.value)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(seconds.choices.map((choice) => choice.label)).toEqual(['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55']);
    expect([minutes.value, seconds.value]).toEqual([1, 30]);
  });

  it('shows an odd time at the nearest 5 seconds', () => {
    expect(timeColumns(67, () => {})[1].value).toBe(5);
    expect(timeColumns(58, () => {})[1].value).toBe(0);
  });

  it('keeps the other column when one changes', () => {
    const onChange = vi.fn();
    const [minutes, seconds] = timeColumns(90, onChange);
    minutes.onChange(3);
    seconds.onChange(10);
    expect(onChange.mock.calls).toEqual([[210], [70]]);
  });

  it('never goes below 5 seconds', () => {
    const onChange = vi.fn();
    timeColumns(30, onChange)[1].onChange(0);
    expect(onChange).toHaveBeenCalledWith(5);
  });
});
