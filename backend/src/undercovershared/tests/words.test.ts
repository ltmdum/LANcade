import { describe, it, expect } from 'vitest';
import commonWords from '../../../../data/words/common-words.json' with { type: 'json' };
import { selectRandomWord } from '../words.js';

describe('selectRandomWord', () => {
  it('starts the word list afresh once every word has been used', () => {
    const used = new Set(commonWords);

    expect(commonWords).toContain(selectRandomWord(used));
    expect(used.size).toBe(0);
  });
});
