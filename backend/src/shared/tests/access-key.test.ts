import { describe, expect, it } from 'vitest';
import { classifyAccessKey } from '../utils/access-key.js';

const GAME_MASTER = 'MASTER01';
const PLAYER = 'PLAYER02';

describe('classifyAccessKey', () => {
  it('identifies a Game Master key', () => {
    expect(classifyAccessKey(GAME_MASTER, GAME_MASTER, PLAYER)).toBe('gameMaster');
  });

  it('identifies a player key', () => {
    expect(classifyAccessKey(PLAYER, GAME_MASTER, PLAYER)).toBe('player');
  });

  it('returns null for an unknown key of the right length', () => {
    expect(classifyAccessKey('UNKNOWN1', GAME_MASTER, PLAYER)).toBeNull();
  });

  it('returns null for missing or non-string input', () => {
    expect(classifyAccessKey(undefined, GAME_MASTER, PLAYER)).toBeNull();
    expect(classifyAccessKey(null, GAME_MASTER, PLAYER)).toBeNull();
    expect(classifyAccessKey(12345678, GAME_MASTER, PLAYER)).toBeNull();
  });

  it('returns null when length does not match', () => {
    expect(classifyAccessKey('short', GAME_MASTER, PLAYER)).toBeNull();
    expect(classifyAccessKey(GAME_MASTER + 'extra', GAME_MASTER, PLAYER)).toBeNull();
  });

  it('keys of different lengths from each other yield null on a mismatch', () => {
    // If keys ever had different lengths, classification only succeeds for an
    // exact match; otherwise we bail without leaking any timing signal.
    expect(classifyAccessKey('A', 'AB', 'C')).toBeNull();
  });
});
