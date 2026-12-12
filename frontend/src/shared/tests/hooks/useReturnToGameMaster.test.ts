import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { useReturnToGameMaster } from '../../hooks/useReturnToGameMaster';

const player = { mode: 'player', key: 'PK' } as const;
const gameMaster = { mode: 'gameMaster', key: 'GMKEY' } as const;

describe('useReturnToGameMaster', () => {
  const originalLocation = window.location;
  let replace: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    localStorage.clear();
    replace = vi.fn();
    Object.defineProperty(window, 'location', { value: { ...window.location, search: '', replace }, writable: true });
  });

  afterEach(() => {
    Object.defineProperty(window, 'location', { value: originalLocation, writable: true });
    vi.unstubAllGlobals();
  });

  /**
   * Answer the key check with a status.
   * @param status HTTP status, or null for a request that fails.
   * @returns The fetch mock.
   */
  function answer(status: number | null) {
    const fetchMock = status === null
      ? vi.fn().mockRejectedValue(new Error('offline'))
      : vi.fn().mockResolvedValue({ ok: status < 300, status });
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  it('remembers the Game Master key once the server has accepted it', () => {
    const { rerender } = renderHook(({ connected }) => useReturnToGameMaster(gameMaster, connected, true), {
      initialProps: { connected: false },
    });
    expect(localStorage.getItem('gameMasterKey')).toBeNull();

    rerender({ connected: true });
    expect(localStorage.getItem('gameMasterKey')).toBe('GMKEY');
  });

  it('sends a returning Game Master back to their link while the key is still current', async () => {
    localStorage.setItem('gameMasterKey', 'GMKEY');
    window.location.search = '?inApp';
    const fetchMock = answer(204);

    renderHook(() => useReturnToGameMaster(player, true, true));

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/gm/GMKEY?inApp'));
    expect(fetchMock).toHaveBeenCalledWith('/api/takeover/check?key=GMKEY');
  });

  it.each([410, 401])('forgets a key the server no longer accepts (%i)', async (status) => {
    localStorage.setItem('gameMasterKey', 'OLD');
    answer(status);

    renderHook(() => useReturnToGameMaster(player, true, true));

    await waitFor(() => expect(localStorage.getItem('gameMasterKey')).toBeNull());
    expect(replace).not.toHaveBeenCalled();
  });

  it('keeps the key when the server cannot be reached', async () => {
    localStorage.setItem('gameMasterKey', 'GMKEY');
    const fetchMock = answer(null);

    renderHook(() => useReturnToGameMaster(player, true, true));

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(localStorage.getItem('gameMasterKey')).toBe('GMKEY');
    expect(replace).not.toHaveBeenCalled();
  });

  it('stays on the player link unless the first player becomes Game Master', () => {
    localStorage.setItem('gameMasterKey', 'GMKEY');
    const fetchMock = answer(204);

    renderHook(() => useReturnToGameMaster(player, true, false));

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('checks nothing on a device that has never been Game Master', () => {
    const fetchMock = answer(204);

    renderHook(() => useReturnToGameMaster(player, true, true));

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
