import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** The folders made in the current test, removed after it. */
const made = new Set<string>();

/**
 * Make a folder of files for one test, removed after it: word lists to pass as
 * `WORDS_DATA_DIR`, a docs folder as `DOCS_DIR`, and the like.
 * @param files Each file's path in the folder (folders are made as needed), and its text.
 * @returns The folder's path.
 */
export function fixtureDir(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lancade-api-'));
  made.add(dir);
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), text);
  }
  return dir;
}

/**
 * Remove every folder the test made.
 */
export function removeFixtureDirs(): void {
  for (const dir of made) fs.rmSync(dir, { recursive: true, force: true });
  made.clear();
}
