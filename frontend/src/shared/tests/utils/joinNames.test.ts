import { describe, it, expect } from 'vitest';
import { joinNames } from '../../utils/joinNames';

describe('joinNames', () => {
  it('joins names the way a sentence would', () => {
    expect(joinNames([])).toBe('');
    expect(joinNames(['Bob'])).toBe('Bob');
    expect(joinNames(['Bob', 'Carol'])).toBe('Bob and Carol');
    expect(joinNames(['Bob', 'Carol', 'Dave'])).toBe('Bob, Carol and Dave');
  });
});
