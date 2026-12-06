import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useHandoverNotice, markBecameGameMaster, HANDOVER_NOTICE_MS } from '../../hooks/useHandoverNotice';

/**
 * Point the window at a location for the test.
 * @param pathname Path.
 * @param search Query string.
 */
function setLocation(pathname: string, search = '') {
  Object.defineProperty(window, 'location', { value: { ...window.location, pathname, search }, writable: true });
}

describe('useHandoverNotice', () => {
  const originalLocation = window.location;

  beforeEach(() => {
    sessionStorage.clear();
    vi.spyOn(window.history, 'replaceState').mockImplementation(() => {});
  });

  afterEach(() => {
    Object.defineProperty(window, 'location', { value: originalLocation, writable: true });
    vi.restoreAllMocks();
  });

  it('tells a player who has just taken over that they are now the Game Master, once', () => {
    markBecameGameMaster();
    setLocation('/gm/NEW');

    const { result } = renderHook(() => useHandoverNotice(true));
    expect(result.current).toBe("You're now the Game Master.");

    const again = renderHook(() => useHandoverNotice(true));
    expect(again.result.current).toBeNull();
  });

  it('tells the old Game Master who the Game Master is now, and tidies the link', () => {
    setLocation('/p/PK', '?newGameMaster=Alice');

    const { result } = renderHook(() => useHandoverNotice(false));

    expect(result.current).toBe('Alice is now the Game Master.');
    expect(window.history.replaceState).toHaveBeenCalledWith(null, '', '/p/PK');
  });

  it('says nothing otherwise', () => {
    setLocation('/p/PK');
    expect(renderHook(() => useHandoverNotice(false)).result.current).toBeNull();
  });

  it('takes the notice down after a few seconds', () => {
    vi.useFakeTimers();
    try {
      markBecameGameMaster();
      setLocation('/gm/NEW');
      const { result } = renderHook(() => useHandoverNotice(true));

      act(() => { vi.advanceTimersByTime(HANDOVER_NOTICE_MS - 1); });
      expect(result.current).toBe("You're now the Game Master.");
      act(() => { vi.advanceTimersByTime(1); });
      expect(result.current).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
