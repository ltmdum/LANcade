import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const FIXTURES = path.join(import.meta.dirname, 'fixtures');

/**
 * Makes a docs folder in a temporary directory from the fixtures: tiny files made by ffmpeg,
 * named after their format and width.
 * @param {Record<string, string>} files Each file's path in the folder, and the fixture to copy there.
 * @returns {string} The folder.
 */
export function docsFolder(files) {
  const docs = fs.mkdtempSync(path.join(os.tmpdir(), 'docs-'));
  for (const [file, fixture] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(docs, file)), { recursive: true });
    fs.copyFileSync(path.join(FIXTURES, fixture), path.join(docs, file));
  }
  return docs;
}

/**
 * The path of a fixture.
 * @param {string} name The fixture's file name.
 * @returns {string} Its path.
 */
export function fixture(name) {
  return path.join(FIXTURES, name);
}

/**
 * Runs the CI step that checks a docs folder's media.
 * @param {string} docs The docs folder.
 * @returns {{ status: number | null, stdout: string }} Its exit code and what it printed.
 */
export function checkMedia(docs) {
  const script = path.join(import.meta.dirname, '..', 'check-media.js');
  const { status, stdout, stderr } = spawnSync(process.execPath, [script, docs], { encoding: 'utf-8' });
  return { status, stdout: stdout + stderr };
}
