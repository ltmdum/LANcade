import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import {
  useSustainedConnectionLoss,
  CONNECTION_LOSS_GRACE_MS,
} from '../../hooks/useSustainedConnectionLoss';
import { CONNECTION_LOST_MESSAGE } from '../../hooks/useServerState';

describe('useSustainedConnectionLoss', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('reports a loss only once it has lasted the whole grace period', () => {
    const { result } = renderHook(() => useSustainedConnectionLoss(CONNECTION_LOST_MESSAGE));
    expect(result.current).toBe(false);

    act(() => {
      vi.advanceTimersByTime(CONNECTION_LOSS_GRACE_MS - 1);
    });
    expect(result.current).toBe(false);

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current).toBe(true);
  });

  it('never reports a loss while connected', () => {
    const { result } = renderHook(() => useSustainedConnectionLoss('Connected'));

    act(() => {
      vi.advanceTimersByTime(CONNECTION_LOSS_GRACE_MS * 10);
    });

    expect(result.current).toBe(false);
  });

  it('restarts the grace period after a brief reconnection', () => {
    const { result, rerender } = renderHook(
      ({ connection }) => useSustainedConnectionLoss(connection),
      { initialProps: { connection: CONNECTION_LOST_MESSAGE } }
    );
    act(() => {
      vi.advanceTimersByTime(CONNECTION_LOSS_GRACE_MS - 1000);
    });

    rerender({ connection: 'Connected' });
    rerender({ connection: CONNECTION_LOST_MESSAGE });
    act(() => {
      vi.advanceTimersByTime(CONNECTION_LOSS_GRACE_MS - 1);
    });

    expect(result.current).toBe(false);
  });

  it('clears the loss as soon as the connection returns', () => {
    const { result, rerender } = renderHook(
      ({ connection }) => useSustainedConnectionLoss(connection),
      { initialProps: { connection: CONNECTION_LOST_MESSAGE } }
    );
    act(() => {
      vi.advanceTimersByTime(CONNECTION_LOSS_GRACE_MS);
    });
    expect(result.current).toBe(true);

    rerender({ connection: 'Connected' });

    expect(result.current).toBe(false);
  });

  it('accepts a custom grace period', () => {
    const { result } = renderHook(() => useSustainedConnectionLoss(CONNECTION_LOST_MESSAGE, 500));

    act(() => {
      vi.advanceTimersByTime(500);
    });

    expect(result.current).toBe(true);
  });
});
