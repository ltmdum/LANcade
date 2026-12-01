import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import type { LifecycleStage } from '@lancade/shared';
import { useBetweenRoundsCountdown } from '../../hooks/useBetweenRoundsCountdown';
import { START_COUNTDOWN_OVERLAY_MS } from '../../components/StartCountdown';

/**
 * Render the hook starting at the given stage.
 * @param stage Initial lifecycle stage.
 * @param enabled Whether the game opts in.
 * @returns renderHook result, rerenderable with new props.
 */
function renderCountdown(stage: LifecycleStage, enabled = true) {
  return renderHook(
    (props: { stage: LifecycleStage; enabled: boolean }) =>
      useBetweenRoundsCountdown(props.stage, props.enabled),
    { initialProps: { stage, enabled } }
  );
}

describe('useBetweenRoundsCountdown', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts a countdown when the next round starts from Between rounds', () => {
    const { result, rerender } = renderCountdown('between-rounds');
    expect(result.current).toBeNull();

    rerender({ stage: 'playing', enabled: true });

    expect(result.current).not.toBeNull();
  });

  it('clears the countdown once the overlay has finished', () => {
    const { result, rerender } = renderCountdown('between-rounds');
    rerender({ stage: 'playing', enabled: true });

    act(() => {
      vi.advanceTimersByTime(START_COUNTDOWN_OVERLAY_MS);
    });

    expect(result.current).toBeNull();
  });

  it('does not start a countdown when the game starts from the lobby', () => {
    const { result, rerender } = renderCountdown('lobby');

    rerender({ stage: 'playing', enabled: true });

    expect(result.current).toBeNull();
  });

  it('does not start a countdown for games that have not opted in', () => {
    const { result, rerender } = renderCountdown('between-rounds', false);

    rerender({ stage: 'playing', enabled: false });

    expect(result.current).toBeNull();
  });
});
