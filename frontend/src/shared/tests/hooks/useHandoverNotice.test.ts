import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useHandoverNotice, markBecameAdmin } from '../../hooks/useHandoverNotice';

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

  it('tells a player who has just taken over that they are now the admin, once', () => {
    markBecameAdmin();
    setLocation('/admin/NEW');

    const { result } = renderHook(() => useHandoverNotice(true));
    expect(result.current).toBe("You're now the admin.");

    const again = renderHook(() => useHandoverNotice(true));
    expect(again.result.current).toBeNull();
  });

  it('tells the old admin who the admin is now, and tidies the link', () => {
    setLocation('/p/PK', '?newAdmin=Alice');

    const { result } = renderHook(() => useHandoverNotice(false));

    expect(result.current).toBe('Alice is now the admin.');
    expect(window.history.replaceState).toHaveBeenCalledWith(null, '', '/p/PK');
  });

  it('says nothing otherwise', () => {
    setLocation('/p/PK');
    expect(renderHook(() => useHandoverNotice(false)).result.current).toBeNull();
  });
});
