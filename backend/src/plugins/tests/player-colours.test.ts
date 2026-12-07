import { describe, it, expect } from 'vitest';
import { createPlayerColours, PLAYER_COLOUR_COUNT } from '../player-colours.js';

describe('player colours', () => {
  it('gives each newcomer the first colour nobody has', () => {
    const colours = createPlayerColours();
    expect(colours.update(['a', 'b', 'c'])).toEqual({ a: 0, b: 1, c: 2 });
  });

  it('keeps a player\'s colour while they stay', () => {
    const colours = createPlayerColours();
    colours.update(['a', 'b']);
    expect(colours.update(['a', 'b', 'c'])).toEqual({ a: 0, b: 1, c: 2 });
  });

  it('frees the colour of someone who leaves for the next newcomer', () => {
    const colours = createPlayerColours();
    colours.update(['a', 'b', 'c']);
    expect(colours.update(['a', 'c', 'd'])).toEqual({ a: 0, c: 2, d: 1 });
  });

  it('shares out colours evenly once every colour is taken', () => {
    const colours = createPlayerColours();
    const ids = Array.from({ length: PLAYER_COLOUR_COUNT + 2 }, (_, i) => `p${i}`);
    const result = colours.update(ids);
    expect(result.p8).toBe(0);
    expect(result.p9).toBe(1);
  });

  it('forgets every colour when cleared', () => {
    const colours = createPlayerColours();
    colours.update(['a', 'b']);
    colours.clear();
    expect(colours.update(['b'])).toEqual({ b: 0 });
  });
});
