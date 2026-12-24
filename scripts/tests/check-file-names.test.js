import { describe, it, expect } from 'vitest';
import { windowsUnsafePaths } from '../check-file-names.js';

describe('the file name check', () => {
  it('fails each path Windows cannot check out, and passes the rest', () => {
    const safe = ['fuzz/encoded-nul', 'fuzz/console', 'docs/.hidden', 'docs/a.md'];
    const unsafe = ['fuzz/nul', 'Com1.txt/a', 'a/b?.txt', 'a/back\\slash', 'a/dot./b', 'a/space ', 'Docs/A.md'];

    expect(windowsUnsafePaths([...safe, ...unsafe]).map(({ path }) => path)).toEqual(unsafe);
  });
});
