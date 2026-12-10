import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const SRC = path.resolve(__dirname, '../../..');

/**
 * Every .tsx file outside the tests.
 * @param dir Folder to search.
 * @returns File paths.
 */
function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'tests' ? [] : sourceFiles(full);
    return entry.name.endsWith('.tsx') && !entry.name.endsWith('.test.tsx') ? [full] : [];
  });
}

describe('text boxes', () => {
  it("all use NO_AUTOFILL, so Chrome doesn't cover them with its saved passwords, cards and addresses strip", () => {
    const missing = sourceFiles(SRC).flatMap((file) => {
      const inputs = fs.readFileSync(file, 'utf8').match(/<input\b[\s\S]*?\/>/g) ?? [];
      return inputs
        .filter((tag) => !/type="(checkbox|number)"|readOnly/.test(tag))
        .filter((tag) => !tag.includes('{...NO_AUTOFILL}'))
        .map(() => path.relative(SRC, file));
    });
    expect(missing).toEqual([]);
  });
});
