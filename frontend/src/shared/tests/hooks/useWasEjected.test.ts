import { describe, it, expect } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useWasEjected } from '../../hooks/useWasEjected';

interface Props {
  playerId: string;
  isInGame: boolean;
  sessionId: string | undefined;
}

/**
 * Render the hook with props that can be changed by rerendering.
 * @param initialProps Props for the first render.
 * @returns The render result.
 */
function renderEjected(initialProps: Props) {
  return renderHook((props: Props) => useWasEjected(props.playerId, props.isInGame, props.sessionId), {
    initialProps,
  });
}

describe('useWasEjected', () => {
  it('reports an ejection once someone in the game is no longer listed', () => {
    const { result, rerender } = renderEjected({ playerId: 'p1', isInGame: true, sessionId: 's1' });
    expect(result.current).toBe(false);

    rerender({ playerId: 'p1', isInGame: false, sessionId: 's1' });

    expect(result.current).toBe(true);
  });

  it('does not report an ejection for someone who was never in the game', () => {
    const { result } = renderEjected({ playerId: 'stale', isInGame: false, sessionId: 's1' });

    expect(result.current).toBe(false);
  });

  it('ignores the time before any state has arrived', () => {
    const { result, rerender } = renderEjected({ playerId: 'p1', isInGame: false, sessionId: undefined });
    rerender({ playerId: 'p1', isInGame: true, sessionId: 's1' });

    expect(result.current).toBe(false);
  });

  it('does not report an ejection once the device has forgotten its id', () => {
    const { result, rerender } = renderEjected({ playerId: 'p1', isInGame: true, sessionId: 's1' });

    rerender({ playerId: '', isInGame: false, sessionId: 's1' });

    expect(result.current).toBe(false);
  });

  it('clears once they join again', () => {
    const { result, rerender } = renderEjected({ playerId: 'p1', isInGame: true, sessionId: 's1' });
    rerender({ playerId: 'p1', isInGame: false, sessionId: 's1' });

    rerender({ playerId: 'p2', isInGame: true, sessionId: 's1' });

    expect(result.current).toBe(false);
  });

  it('does not report an ejection when the session resets', () => {
    const { result, rerender } = renderEjected({ playerId: 'p1', isInGame: true, sessionId: 's1' });

    rerender({ playerId: 'p1', isInGame: false, sessionId: 's2' });
    rerender({ playerId: 'p1', isInGame: false, sessionId: 's2' });

    expect(result.current).toBe(false);
  });

  it('reports an ejection from the new session after a reset', () => {
    const { result, rerender } = renderEjected({ playerId: 'p1', isInGame: false, sessionId: 's1' });
    rerender({ playerId: 'p2', isInGame: true, sessionId: 's2' });

    rerender({ playerId: 'p2', isInGame: false, sessionId: 's2' });

    expect(result.current).toBe(true);
  });
});
