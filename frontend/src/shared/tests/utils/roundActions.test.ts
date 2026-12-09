import { describe, it, expect, vi, afterEach } from 'vitest';
import { handlePlayAgain } from '../../utils/roundActions';

describe('handlePlayAgain', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('says nothing when the round starts, since the round itself shows it', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ ok: true }) }));
    expect(await handlePlayAgain(60000, 'KEY')).toEqual({ success: true, statusMessage: '' });
  });

  it('says when the round could not start', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 409, json: async () => ({}) }));
    expect(await handlePlayAgain(60000, 'KEY')).toEqual({ success: false, statusMessage: 'Could not start the round.' });
  });

  it('says when the server could not be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    expect(await handlePlayAgain(60000, 'KEY')).toEqual({ success: false, statusMessage: 'Could not start the round.' });
  });
});
