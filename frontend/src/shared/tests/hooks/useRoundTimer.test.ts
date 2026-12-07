import { describe, it, expect } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { formatRoundTime, useRoundTimer } from '../../hooks/useRoundTimer';

describe('useRoundTimer', () => {
  it("starts at the game's default", () => {
    const { result } = renderHook(() => useRoundTimer('a', { minutes: '00', seconds: '20' }));
    expect(result.current).toMatchObject({ minutes: 0, seconds: 20 });
  });

  it('uses 1:30 for a game without a default', () => {
    const { result } = renderHook(() => useRoundTimer('a'));
    expect(result.current).toMatchObject({ minutes: 1, seconds: 30 });
  });

  it('goes back to the default when the game changes', () => {
    const { result, rerender } = renderHook(({ id }) => useRoundTimer(id, { minutes: '02', seconds: '00' }), { initialProps: { id: 'a' } });
    act(() => result.current.set(5, 15));
    expect(result.current).toMatchObject({ minutes: 5, seconds: 15 });
    rerender({ id: 'b' });
    expect(result.current).toMatchObject({ minutes: 2, seconds: 0 });
  });
});

describe('formatRoundTime', () => {
  it('shows minutes and two-digit seconds', () => {
    expect(formatRoundTime(1, 30)).toBe('1:30');
    expect(formatRoundTime(0, 5)).toBe('0:05');
  });
});
