import { describe, it, expect, vi, afterEach } from 'vitest';
import { submitVotes } from '../../utils/api';

describe('votes API', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sends the ballot with the player and key', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ ok: true }) });
    vi.stubGlobal('fetch', fetchMock);
    await submitVotes('p1', { votes: { targetPlayerId: 'p2' } }, 'KEY');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ playerId: 'p1', key: 'KEY', votes: { targetPlayerId: 'p2' } });
  });
});
