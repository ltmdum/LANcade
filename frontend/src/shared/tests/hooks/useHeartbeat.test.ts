import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useHeartbeat, HEARTBEAT_INTERVAL_MS } from '../../hooks/useHeartbeat';
import { PAGE_ID } from '../../utils/pageId';

describe('useHeartbeat', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    fetchMock.mockReset().mockResolvedValue({ ok: true, status: 204 });
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('says the device is still there straight away, then every few seconds', () => {
    renderHook(() => useHeartbeat('KEY', 'p1'));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(`/api/heartbeat?key=KEY&page=${PAGE_ID}&playerId=p1`, { method: 'POST', keepalive: true });

    vi.advanceTimersByTime(HEARTBEAT_INTERVAL_MS * 2);

    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('leaves out the player id until the device has joined', () => {
    renderHook(() => useHeartbeat('KEY', ''));

    expect(fetchMock).toHaveBeenCalledWith(`/api/heartbeat?key=KEY&page=${PAGE_ID}`, { method: 'POST', keepalive: true });
  });

  it('sends nothing without a key', () => {
    renderHook(() => useHeartbeat('', 'p1'));
    vi.advanceTimersByTime(HEARTBEAT_INTERVAL_MS * 2);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('stops when the page goes away', () => {
    const { unmount } = renderHook(() => useHeartbeat('KEY', 'p1'));
    unmount();
    vi.advanceTimersByTime(HEARTBEAT_INTERVAL_MS * 2);

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('ignores a failed heartbeat', async () => {
    fetchMock.mockRejectedValueOnce(new Error('offline'));
    renderHook(() => useHeartbeat('KEY', 'p1'));
    await Promise.resolve();

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
