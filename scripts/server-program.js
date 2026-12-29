/**
 * Finds and runs a CMake preset's build of one of the server's programs, for `npm start`,
 * `npm run dev` and the API suite. Visual Studio's generator puts a program in a folder named
 * after the build's configuration, with `.exe`, and npm runs scripts in cmd.exe on Windows, which
 * can't run `build/...`.
 *
 *   node scripts/server-program.js <preset> <program>, e.g. release desktop/lancade-server
 */

import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Where a preset's build puts a program: Visual Studio's generator on Windows, a
 * single-configuration one (Ninja, Make) elsewhere.
 * @param {string} preset The preset, e.g. `dev`.
 * @param {string} program The program's path in the build folder on Linux, e.g. `desktop/lancade-server`.
 * @param {string} [platform] `process.platform`, unless a test names another.
 * @returns {string} Its path from LANcade's root folder, with forward slashes.
 */
export function programPath(preset, program, platform = process.platform) {
  const build = `server/build/${preset}`;
  if (platform !== 'win32') return `${build}/${program}`;
  const presets = JSON.parse(fs.readFileSync(path.join(ROOT, 'server', 'CMakePresets.json'), 'utf-8'));
  const { configuration } = presets.buildPresets.find(({ name }) => name === preset);
  return `${build}/${path.posix.dirname(program)}/${configuration}/${path.posix.basename(program)}.exe`;
}

/**
 * Runs a program in this one's terminal until it exits, passing on the SIGINT and SIGTERM this
 * one gets (Windows can only kill it outright), as npm and nodemon stop a script.
 * @param {string[]} command The program and its arguments.
 * @returns {Promise<number>} Its exit code, or 1 if a signal ended it.
 */
export function runProgram([file, ...args]) {
  const child = spawn(file, args, { stdio: 'inherit' });
  const forward = (signal) => child.kill(signal);
  process.on('SIGINT', forward).on('SIGTERM', forward);
  return new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', (code) => resolve(code ?? 1));
  }).finally(() => process.off('SIGINT', forward).off('SIGTERM', forward));
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [preset, program] = process.argv.slice(2);
  process.exitCode = await runProgram([path.join(ROOT, programPath(preset, program))]).catch((error) => {
    console.error(error.message);
    return 1;
  });
}
