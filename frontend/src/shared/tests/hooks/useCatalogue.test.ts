import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { useCatalogue } from '../../hooks/useCatalogue';

const game = { id: 'quickfire', name: 'Quick Fire', shortName: 'Quick Fire', tagline: 't', howToPlay: ['a', 'b', 'c'], icon: '<svg/>', medals: true, minPlayers: 2 };

describe('useCatalogue', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('fetches the enabled games with the access key', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ games: [game] }) });
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => useCatalogue('KEY 1'));
    await waitFor(() => expect(result.current).toEqual([game]));
    expect(fetchMock).toHaveBeenCalledWith('/api/catalogue?key=KEY%201');
  });

  it('stays empty when the request fails', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('offline'));
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => useCatalogue('KEY'));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(result.current).toEqual([]);
  });

  it('stays empty when refused', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, json: async () => ({ error: 'unauthorized' }) });
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => useCatalogue('KEY'));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(result.current).toEqual([]);
  });

  it('does not ask without a key', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    renderHook(() => useCatalogue(''));
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
