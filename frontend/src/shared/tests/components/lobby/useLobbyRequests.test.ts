import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useLobbyRequests } from '../../../components/lobby/useLobbyRequests';

describe('useLobbyRequests', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('clears the last problem when a request works', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({ ok: false, status: 400, json: async () => ({}) })
      .mockResolvedValue({ ok: true, status: 200, json: async () => ({}) });
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => useLobbyRequests('GKEY', () => {}));
    await act(async () => { result.current.eject('jo'); });
    await waitFor(() => expect(result.current.problem).toBe('Could not eject them. Try again.'));
    await act(async () => { result.current.eject('jo'); });
    await waitFor(() => expect(result.current.problem).toBe(''));
  });
});
