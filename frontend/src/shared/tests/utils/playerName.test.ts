import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { submitPlayerName } from '../../utils/playerName';

/**
 * Answer every request with this status and body.
 * @param status HTTP status.
 * @param body JSON body.
 */
function respond(status: number, body: object = {}) {
  const fetchMock = vi.fn().mockResolvedValue({ ok: status < 400, status, json: async () => body });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('submitPlayerName', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it('saves the player the server accepts, on this device too', async () => {
    respond(200, { playerId: 'p1', name: 'Sam' });
    expect(await submitPlayerName(' Sam ', '', 'KEY')).toEqual({ ok: true, playerId: 'p1', name: 'Sam' });
    expect(localStorage.getItem('playerId')).toBe('p1');
    expect(localStorage.getItem('playerName')).toBe('Sam');
  });

  it("renames this device's player by sending their id", async () => {
    const fetchMock = respond(200, { playerId: 'p1', name: 'Sammy' });
    await submitPlayerName('Sammy', 'p1', 'KEY');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ name: 'Sammy', playerId: 'p1' });
  });

  it.each([
    [401, 'Invalid invite link.'],
    [409, 'That name is taken. Pick another.'],
    [400, 'Could not join as player.'],
  ])('explains a %i', async (status, error) => {
    respond(status);
    expect(await submitPlayerName('Sam', '', 'KEY')).toEqual({ ok: false, error });
  });

  it('explains a lost connection', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    expect(await submitPlayerName('Sam', '', 'KEY')).toEqual({ ok: false, error: 'Could not join as player.' });
  });

  it('asks for a name before sending anything', async () => {
    const fetchMock = respond(200);
    expect(await submitPlayerName('  ', '', 'KEY')).toEqual({ ok: false, error: 'Enter a name to join.' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('needs an invite link', async () => {
    expect(await submitPlayerName('Sam', '', '')).toEqual({ ok: false, error: 'Open this app from a valid invite link.' });
  });
});
