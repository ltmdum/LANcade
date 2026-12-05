import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useClockSkew } from '../../hooks/useClockSkew';

describe('useClockSkew', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('measures how far the client clock is ahead of the server clock', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:10Z'));
    const serverTime = new Date('2026-01-01T00:00:04Z').getTime();

    const { result } = renderHook(() => useClockSkew(serverTime));

    expect(result.current).toBe(6000);
  });

  it('returns zero when no server time is available', () => {
    const { result } = renderHook(() => useClockSkew(undefined));

    expect(result.current).toBe(0);
  });

  it('improves its estimate when an update arrives with less delay', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:10Z'));
    const { result, rerender } = renderHook(({ serverTime }) => useClockSkew(serverTime), {
      initialProps: { serverTime: new Date('2026-01-01T00:00:05Z').getTime() },
    });
    expect(result.current).toBe(5000);

    rerender({ serverTime: new Date('2026-01-01T00:00:08Z').getTime() });

    expect(result.current).toBe(2000);
  });

  it('is not thrown off by an old update read late, as when a phone wakes up', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:10Z'));
    const { result, rerender } = renderHook(({ serverTime }) => useClockSkew(serverTime), {
      initialProps: { serverTime: new Date('2026-01-01T00:00:10Z').getTime() },
    });

    vi.setSystemTime(new Date('2026-01-01T00:00:45Z'));
    rerender({ serverTime: new Date('2026-01-01T00:00:40Z').getTime() });

    expect(result.current).toBe(0);
  });
});
