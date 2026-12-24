#!/usr/bin/env node

/**
 * Fails on a tracked path Windows can't check out: a reserved device name (CON, PRN, AUX, NUL,
 * COM1-9, LPT1-9, with any extension), a character from <>:"|?*\ or a control character, a name
 * ending in a dot or space, or a path that differs from another only by case.
 *
 *   node scripts/check-file-names.js
 */

import { execFileSync } from 'child_process';
import path from 'path';
import { pathToFileURL } from 'url';

/** Each rule a path breaks, as a pattern over the whole `/`-separated path. */
const RULES = [
  [/(^|\/)(con|prn|aux|nul|com[1-9]|lpt[1-9]) *(\.|\/|$)/i, 'a reserved device name'],
  [/[<>:"|?*\\\u0000-\u001f]/, 'a character Windows forbids'],
  [/[. ](\/|$)/, 'a name ending in a dot or space'],
];

/**
 * Finds the paths Windows can't check out.
 * @param {string[]} paths Paths as `git ls-files` lists them.
 * @returns {{ path: string, problem: string }[]} Each such path and why, in the order given.
 */
export function windowsUnsafePaths(paths) {
  const byLowerCase = new Map();
  const unsafe = [];
  for (const file of paths) {
    const rule = RULES.find(([pattern]) => pattern.test(file));
    const twin = byLowerCase.get(file.toLowerCase());
    if (rule) unsafe.push({ path: file, problem: rule[1] });
    else if (twin) unsafe.push({ path: file, problem: `differs from ${twin} only by case` });
    byLowerCase.set(file.toLowerCase(), twin ?? file);
  }
  return unsafe;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = path.join(import.meta.dirname, '..');
  const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf-8' }).split('\0').filter(Boolean);
  const unsafe = windowsUnsafePaths(tracked);
  for (const { path: file, problem } of unsafe) console.log(`${file}: ${problem}`);
  if (unsafe.length > 0) process.exit(1);
}
