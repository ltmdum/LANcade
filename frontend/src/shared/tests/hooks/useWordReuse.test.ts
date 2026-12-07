import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useWordReuse } from '../../hooks/useWordReuse';

describe('useWordReuse', () => {
  afterEach(() => vi.unstubAllGlobals());

  it("reads the server's setting", async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ enabled: false }) }));
    const { result } = renderHook(() => useWordReuse('KEY'));
    await waitFor(() => expect(result.current[0]).toBe(false));
  });

  it('blocks earlier words until told otherwise', () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const { result } = renderHook(() => useWordReuse('KEY'));
    expect(result.current[0]).toBe(true);
  });

  it('saves a change', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => useWordReuse('KEY'));
    act(() => result.current[1](false));
    expect(result.current[0]).toBe(false);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/game-master/word-reuse', expect.objectContaining({ method: 'PUT' })));
  });

  it('does nothing with the server without a key', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => useWordReuse(''));
    act(() => result.current[1](false));
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
