import { describe, it, expect } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useWasEjected } from '../../hooks/useWasEjected';

interface Props {
  playerId: string;
  isInGame: boolean;
  hasState: boolean;
}

/**
 * Render the hook with props that can be changed by rerendering.
 * @param initialProps Props for the first render.
 * @returns The render result.
 */
function renderEjected(initialProps: Props) {
  return renderHook((props: Props) => useWasEjected(props.playerId, props.isInGame, props.hasState), {
    initialProps,
  });
}

describe('useWasEjected', () => {
  it('reports an ejection once someone in the game is no longer listed', () => {
    const { result, rerender } = renderEjected({ playerId: 'p1', isInGame: true, hasState: true });
    expect(result.current).toBe(false);

    rerender({ playerId: 'p1', isInGame: false, hasState: true });

    expect(result.current).toBe(true);
  });

  it('does not report an ejection for someone who was never in the game', () => {
    const { result } = renderEjected({ playerId: 'stale', isInGame: false, hasState: true });

    expect(result.current).toBe(false);
  });

  it('ignores the time before any state has arrived', () => {
    const { result, rerender } = renderEjected({ playerId: 'p1', isInGame: false, hasState: false });
    rerender({ playerId: 'p1', isInGame: true, hasState: true });

    expect(result.current).toBe(false);
  });

  it('does not report an ejection once the device has forgotten its id', () => {
    const { result, rerender } = renderEjected({ playerId: 'p1', isInGame: true, hasState: true });

    rerender({ playerId: '', isInGame: false, hasState: true });

    expect(result.current).toBe(false);
  });

  it('clears once they join again', () => {
    const { result, rerender } = renderEjected({ playerId: 'p1', isInGame: true, hasState: true });
    rerender({ playerId: 'p1', isInGame: false, hasState: true });

    rerender({ playerId: 'p2', isInGame: true, hasState: true });

    expect(result.current).toBe(false);
  });
});
