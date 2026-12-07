import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { WheelColumn, choiceAt, SETTLE_MS } from '../../../components/lobby/Wheel';

const choices = [0, 5, 10, 15].map((value) => ({ value, label: String(value) }));

/** Give every wheel choice a height, as a browser would. */
function giveRowsHeight(height: number) {
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(height);
}

describe('WheelColumn', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('marks the chosen value', () => {
    render(<WheelColumn label="Seconds" choices={choices} value={10} onChange={() => {}} />);
    expect(screen.getByRole('option', { name: '10' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('option', { name: '5' })).toHaveAttribute('aria-selected', 'false');
  });

  it('scrolls the chosen value into the middle', () => {
    giveRowsHeight(30);
    render(<WheelColumn label="Seconds" choices={choices} value={10} onChange={() => {}} />);
    expect(screen.getByRole('listbox', { name: 'Seconds' }).scrollTop).toBe(60);
  });

  it('chooses a tapped value', () => {
    const onChange = vi.fn();
    render(<WheelColumn label="Seconds" choices={choices} value={0} onChange={onChange} />);
    fireEvent.click(screen.getByRole('option', { name: '15' }));
    expect(onChange).toHaveBeenCalledWith(15);
  });

  it('settles on the value in the middle once scrolling stops', () => {
    vi.useFakeTimers();
    giveRowsHeight(30);
    const onChange = vi.fn();
    render(<WheelColumn label="Seconds" choices={choices} value={0} onChange={onChange} />);
    const list = screen.getByRole('listbox');
    list.scrollTop = 40;
    fireEvent.scroll(list);
    list.scrollTop = 88;
    fireEvent.scroll(list);
    expect(onChange).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(SETTLE_MS); });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(15);
  });

  it('does not report the value it already has', () => {
    vi.useFakeTimers();
    giveRowsHeight(30);
    const onChange = vi.fn();
    render(<WheelColumn label="Seconds" choices={choices} value={5} onChange={onChange} />);
    fireEvent.scroll(screen.getByRole('listbox'));
    act(() => { vi.advanceTimersByTime(SETTLE_MS); });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('shows its unit', () => {
    render(<WheelColumn label="Minutes" unit="min" choices={choices} value={0} onChange={() => {}} />);
    expect(screen.getByText('min')).toBeInTheDocument();
  });
});

describe('choiceAt', () => {
  it('picks the nearest choice, within the list', () => {
    expect(choiceAt(44, 30, 4)).toBe(1);
    expect(choiceAt(46, 30, 4)).toBe(2);
    expect(choiceAt(-20, 30, 4)).toBe(0);
    expect(choiceAt(900, 30, 4)).toBe(3);
  });

  it('picks the first choice before the rows have a height', () => {
    expect(choiceAt(50, 0, 4)).toBe(0);
  });
});
