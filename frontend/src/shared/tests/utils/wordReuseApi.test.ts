import { describe, it, expect, vi, afterEach } from 'vitest';
import { getWordReuse, setWordReuse } from '../../utils/api';

/**
 * Stub `fetch` with a JSON response.
 * @param body Parsed body the response returns.
 * @returns The fetch mock.
 */
function stubFetch(body: unknown) {
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => body });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('word reuse API', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reads the setting from the Game Master endpoint', async () => {
    const fetchMock = stubFetch({ enabled: false });
    const { data } = await getWordReuse('KEY 1');
    expect(fetchMock).toHaveBeenCalledWith('/api/game-master/word-reuse?key=KEY%201');
    expect(data).toEqual({ enabled: false });
  });

  it('writes the setting to the Game Master endpoint', async () => {
    const fetchMock = stubFetch({ ok: true, enabled: true });
    await setWordReuse(true, 'KEY');
    expect(fetchMock).toHaveBeenCalledWith('/api/game-master/word-reuse', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: true, key: 'KEY' }),
    });
  });

  it('no longer calls the generic session endpoint', async () => {
    const fetchMock = stubFetch({ enabled: true });
    await getWordReuse('KEY');
    await setWordReuse(false, 'KEY');
    for (const [url] of fetchMock.mock.calls) {
      expect(url).not.toContain('/api/session');
    }
  });
});
