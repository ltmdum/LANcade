import { describe, it, expect, vi, afterEach } from 'vitest';
import { submitVotes, type Ballot } from '../../utils/api';

describe('votes API', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each<[Ballot, Record<string, unknown>]>([
    [['w1'], { downvotedWordIds: ['w1'] }],
    [{ decision: 'reject' }, { decision: 'reject' }],
    [{ targetPlayerId: 'p2' }, { votes: { targetPlayerId: 'p2' } }],
  ])('sends the ballot %o as %o', async (ballot, sent) => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ ok: true }) });
    vi.stubGlobal('fetch', fetchMock);
    await submitVotes('p1', ballot, 'KEY');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ playerId: 'p1', key: 'KEY', ...sent });
  });
});
