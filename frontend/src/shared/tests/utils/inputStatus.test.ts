import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { inputStatusClass } from '../../utils/inputStatus';

describe('inputStatusClass', () => {
  it('names the green outline for an accepted word, the red one for a rejected word, and none otherwise', () => {
    expect(inputStatusClass('success')).toBe('input-success');
    expect(inputStatusClass('error')).toBe('input-error');
    expect(inputStatusClass('')).toBe('');
    expect(inputStatusClass(undefined)).toBe('');
  });

  it('keeps the outline while the box has focus, as it does when the keyboard stays up', () => {
    const css = fs.readFileSync(path.resolve(import.meta.dirname, '../../../index.css'), 'utf8');
    for (const status of ['success', 'error']) expect(css).toContain(`input.input-${status}:focus`);
  });
});
