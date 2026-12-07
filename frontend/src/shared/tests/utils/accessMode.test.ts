import { describe, expect, it } from 'vitest';
import { isInApp, joinUrl, parseAccess } from '../../utils/accessMode';

describe('parseAccess', () => {
  it('recognises a player path', () => {
    expect(parseAccess('/p/ABC123')).toEqual({ mode: 'player', key: 'ABC123' });
  });

  it('recognises a Game Master path', () => {
    expect(parseAccess('/gm/XYZ789')).toEqual({ mode: 'gameMaster', key: 'XYZ789' });
  });

  it('tolerates a trailing slash', () => {
    expect(parseAccess('/p/ABC/')).toEqual({ mode: 'player', key: 'ABC' });
    expect(parseAccess('/gm/XYZ/')).toEqual({ mode: 'gameMaster', key: 'XYZ' });
  });

  it('returns none for the landing page', () => {
    expect(parseAccess('/')).toEqual({ mode: 'none', key: '' });
    expect(parseAccess('/gm')).toEqual({ mode: 'none', key: '' });
  });

  it('returns none for unknown paths', () => {
    expect(parseAccess('/foo')).toEqual({ mode: 'none', key: '' });
    expect(parseAccess('/p/')).toEqual({ mode: 'none', key: '' });
    expect(parseAccess('/gm/')).toEqual({ mode: 'none', key: '' });
  });

  it('does not accept nested segments after the key', () => {
    expect(parseAccess('/p/ABC/extra')).toEqual({ mode: 'none', key: '' });
    expect(parseAccess('/gm/XYZ/extra')).toEqual({ mode: 'none', key: '' });
  });
});

describe('isInApp', () => {
  it('is true when the link is marked as opened in a host app', () => {
    expect(isInApp('?inApp')).toBe(true);
    expect(isInApp('?inApp=1&x=2')).toBe(true);
  });

  it('is false in a browser', () => {
    expect(isInApp('')).toBe(false);
    expect(isInApp('?newGameMaster=Sam')).toBe(false);
  });
});

describe('joinUrl', () => {
  it('puts the join path on the address the page was opened from', () => {
    expect(joinUrl('http://192.168.1.20:3000', '/p/AB12CD34')).toBe('http://192.168.1.20:3000/p/AB12CD34');
  });
});
