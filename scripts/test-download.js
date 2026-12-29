#!/usr/bin/env node

/**
 * Tests a download as a person runs it. Extracts the archive, checks its VERSION names the commit
 * checked out, runs the API suite against the same build's test host placed beside lancade-server
 * (the suite needs its virtual clock), then starts the archive's lancade-server with no settings
 * but PORT=0, so it finds its files from its own folder and listens on the LAN address it picks,
 * and fetches the player page.
 *
 *   node scripts/test-download.js <archive> <test host> [launcher...]
 *
 * A launcher runs both programs, such as `arch -x86_64` for a universal macOS build's x86_64 half
 * under Rosetta. Needs `npm run build -w shared` first, for the API suite.
 */

import { spawn, spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import readline from 'readline';
import { pathToFileURL } from 'url';

const ROOT = path.join(import.meta.dirname, '..');
const WINDOWS = process.platform === 'win32';
/** How long a server may take to print its startup lines. */
const STARTUP_TIMEOUT_MS = 10_000;
/** The settings a person leaves unset, so the server picks its address and finds its files. */
const UNSET = ['HOST', 'STATIC_DIR', 'WORDS_DATA_DIR', 'DOCS_DIR', 'GAMES_CONFIG_PATH'];
/** A download's VERSION, as the Pi reads it: `<short commit> <commit date, ISO 8601 with its offset>`. */
const VERSION = /^([0-9a-f]{7,40}) \d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:Z|[+-]\d{2}:\d{2})\n$/;

/**
 * Checks a download's VERSION file names the commit it was built from, in the format the Pi reads.
 * @param {string} text The file's text.
 * @param {string} head The full hash of the commit checked out.
 * @throws When the format is wrong or it names another commit.
 */
export function checkVersion(text, head) {
  const commit = VERSION.exec(text)?.[1];
  if (!commit) throw new Error(`VERSION isn't "<short commit> <commit date>": ${JSON.stringify(text)}`);
  if (!head.startsWith(commit)) throw new Error(`VERSION names ${commit}, but the checkout is ${head}.`);
}

/**
 * Waits for a server's startup lines, echoing each line it prints.
 * @param {import('child_process').ChildProcess} server The server.
 * @returns {Promise<string>} The Player URL, once the Game Master URL, the last line, is printed.
 */
function readPlayerUrl(server) {
  return new Promise((resolve, reject) => {
    let playerUrl;
    const timer = setTimeout(() => reject(new Error(`No startup lines in ${STARTUP_TIMEOUT_MS} ms.`)), STARTUP_TIMEOUT_MS);
    server.once('error', (error) => reject(new Error(`The server could not start: ${error.message}`)));
    server.once('exit', (code, signal) => reject(new Error(`The server exited (${signal ?? code}) before its startup lines.`)));
    readline.createInterface({ input: server.stdout }).on('line', (line) => {
      console.log(line);
      playerUrl ??= /^Player URL: (\S+)$/.exec(line)?.[1];
      if (playerUrl && line.startsWith('Game Master URL: ')) {
        clearTimeout(timer);
        resolve(playerUrl);
      }
    });
  });
}

/**
 * Starts a server with no settings but PORT=0, fetches the page at the Player URL it prints, and
 * stops it with SIGTERM. What the server prints goes to this program's output.
 * @param {string[]} command The server's command and its arguments.
 * @returns {Promise<string>} The Player URL.
 * @throws When the server prints no Player URL, the page has no `<div id="root">`, or the server
 *   doesn't exit 0 on SIGTERM (not checked on Windows, where SIGTERM can only kill it).
 */
export async function checkPlayerPage([command, ...args]) {
  const env = { ...process.env, PORT: '0' };
  for (const name of UNSET) delete env[name];
  const server = spawn(command, args, { env, stdio: ['ignore', 'pipe', 'inherit'] });
  const exited = new Promise((resolve) => server.once('exit', (code, signal) => resolve(signal ?? code)));
  let playerUrl;
  try {
    playerUrl = await readPlayerUrl(server);
    const page = await (await fetch(playerUrl)).text();
    if (!page.includes('<div id="root">')) throw new Error(`${playerUrl} has no <div id="root">:\n${page.slice(0, 300)}`);
  } finally {
    if (server.exitCode === null && server.signalCode === null) server.kill('SIGTERM');
  }
  const exit = await exited;
  if (!WINDOWS && exit !== 0) throw new Error(`The server exited (${exit}) on SIGTERM, not 0.`);
  console.log(`Fetched the player page from ${playerUrl}, and the server stopped on SIGTERM.`);
  return playerUrl;
}

/**
 * Runs a command to its end, its output going to this program's output.
 * @param {string} command The command.
 * @param {string[]} args Its arguments.
 * @param {import('child_process').SpawnSyncOptions} [options] Where and with what environment.
 * @throws When it doesn't exit 0.
 */
function run(command, args, options = {}) {
  console.log(`\n== ${[command, ...args].join(' ')}`);
  const { status, error } = spawnSync(command, args, { stdio: 'inherit', ...options });
  if (status !== 0) throw new Error(`${path.basename(command)} failed: ${error?.message ?? `exit ${status}`}`);
}

/**
 * Tests the archive named on the command line.
 * @param {string[]} argv `<archive> <test host> [launcher...]`.
 */
async function main([archive, testHost, ...launcher]) {
  const dir = fs.mkdtempSync(path.join(process.env.RUNNER_TEMP ?? os.tmpdir(), 'download-'));
  // Windows' own tar (bsdtar) reads the zip, which Git Bash's GNU tar can't.
  const tar = WINDOWS ? path.join(process.env.SystemRoot, 'System32', 'tar.exe') : 'tar';
  run(tar, ['-xf', path.resolve(archive), '-C', dir]);
  const folder = path.join(dir, 'lancade');
  const head = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf-8' }).stdout.trim();
  checkVersion(fs.readFileSync(path.join(folder, 'VERSION'), 'utf-8'), head);
  const host = path.join(folder, path.basename(testHost));
  if (/\s/.test(host)) throw new Error(`LANCADE_SERVER can't hold a path with spaces: ${host}`);
  fs.copyFileSync(testHost, host);
  run(process.execPath, [path.join(ROOT, 'node_modules', 'vitest', 'vitest.mjs'), 'run'], {
    cwd: path.join(ROOT, 'api-tests'),
    env: { ...process.env, LANCADE_SERVER: [...launcher, host].join(' ') },
  });
  fs.rmSync(host);
  const server = [...launcher, path.join(folder, WINDOWS ? 'lancade-server.exe' : 'lancade-server')];
  console.log(`\n== ${server.join(' ')}, with no settings but PORT=0`);
  await checkPlayerPage(server);
  fs.rmSync(dir, { recursive: true, force: true });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.length < 4) {
    console.error('Usage: node scripts/test-download.js <archive> <test host> [launcher...]');
    process.exit(1);
  }
  await main(process.argv.slice(2)).catch((error) => {
    console.error(`\n${error.message}`);
    process.exitCode = 1;
  });
}
