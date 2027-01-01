import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { programPath } from '../../scripts/server-program.js';

/** LANcade's root folder. The server command runs here. */
export const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** The server under test, unless `LANCADE_SERVER` names another: the C++ test host's dev build, which `npm test -w server` builds. */
export const DEFAULT_SERVER = programPath('dev', 'test-host/lancade-test-server');

/** The desktop program's release build, which `npm start` runs: a server on real time, for the scripted players' test. */
export const REAL_TIME_SERVER = programPath('release', 'desktop/lancade-server');

/**
 * Every setting the server reads from its environment. None is inherited from the
 * shell running the suite: a test passes the ones it needs.
 */
const SERVER_SETTINGS = [
  'HOST', 'PORT', 'HTTPS_REQUIRED', 'HTTPS_KEY_PATH', 'HTTPS_CERT_PATH', 'CLIENT_GRACE_MS', 'KEY_LENGTH',
  'FIRST_PLAYER_GAME_MASTER', 'RESET_WHEN_EMPTY_MS', 'OFFLINE_HOST', 'STATIC_DIR', 'WORDS_DATA_DIR', 'DOCS_DIR',
  'GAMES_CONFIG_PATH',
];

/** How long a server may take to print its startup lines. */
const STARTUP_TIMEOUT_MS = 10_000;

/** A server under test, started for one test. */
export interface TestServer {
  /** Where it listens, e.g. `http://127.0.0.1:43753`. */
  base: string;
  /** The key in the player link. */
  playerKey: string;
  /** The key in the Game Master link. */
  gameMasterKey: string;
  /**
   * What the server has written to stderr so far, such as its warnings.
   * @returns The text.
   */
  stderr(): string;
  /**
   * Called as each request is sent, if set: the scripted players time moves from it.
   * @param method The request's method.
   * @param path Its path and query.
   * @param body Its JSON body, if any.
   */
  onRequest?(method: string, path: string, body?: object): void;
}

/** How a server that stopped by itself ended: its exit code and everything it printed. */
export interface ServerExit {
  code: number | null;
  stdout: string;
  stderr: string;
}

/** The servers started in the current test, stopped after it. */
const running = new Set<ChildProcess>();

/**
 * Start a fresh server on a free loopback port, and read its address and keys
 * from its three startup lines. It stops after the test.
 * @param env The test's own settings, such as `WORDS_DATA_DIR` or `FIRST_PLAYER_GAME_MASTER`.
 * @param command Its start command, when it isn't the server under test, such as `REAL_TIME_SERVER`.
 * @returns The running server.
 */
export async function startServer(env: Record<string, string> = {}, command = serverCommand()): Promise<TestServer> {
  return readStartupLines(spawnServer(env, command));
}

/**
 * The server under test's start command.
 * @returns `LANCADE_SERVER`, or the C++ test host.
 */
export function serverCommand(): string {
  return process.env.LANCADE_SERVER || DEFAULT_SERVER;
}

/**
 * Start a server that should stop by itself, such as one given a broken config,
 * and wait for it to exit. One still running is stopped after the test.
 * @param env The test's own settings.
 * @returns Its exit code and everything it printed.
 */
export function runServerToExit(env: Record<string, string> = {}): Promise<ServerExit> {
  const child = spawnServer(env, serverCommand());
  let stdout = '';
  let stderr = '';
  child.stdout!.on('data', (chunk: Buffer) => { stdout += chunk.toString(); });
  child.stderr!.on('data', (chunk: Buffer) => { stderr += chunk.toString(); });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`The server was still running after ${STARTUP_TIMEOUT_MS} ms.\n${stdout}`)), STARTUP_TIMEOUT_MS);
    child.once('error', (error) => reject(new Error(`The server could not start: ${error.message}`)));
    child.once('close', (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr });
    });
  });
}

/**
 * A server already running, such as the Pi, the chip or the desktop program, named by the
 * links its startup lines print.
 * @param playerUrl The Player URL.
 * @param gameMasterUrl The Game Master URL, for a client that acts as Game Master.
 * @returns The server. It has no stderr to read.
 */
export function runningServer(playerUrl: string, gameMasterUrl?: string): TestServer {
  return {
    base: new URL(playerUrl).origin,
    playerKey: lastPathPart(playerUrl),
    gameMasterKey: gameMasterUrl ? lastPathPart(gameMasterUrl) : '',
    stderr: () => '',
  };
}

/**
 * Spawn a server on a free loopback port with the test's settings, to be stopped after the test.
 * @param env The test's own settings.
 * @param startCommand Its start command, split on spaces and run from LANcade's root folder.
 * @returns The server's process.
 */
function spawnServer(env: Record<string, string>, startCommand: string): ChildProcess {
  const [command, ...args] = startCommand.split(/\s+/);
  const inherited = Object.fromEntries(Object.entries(process.env).filter(([name]) => !SERVER_SETTINGS.includes(name)));
  const child = spawn(command, args, {
    cwd: ROOT_DIR,
    env: { ...inherited, HOST: '127.0.0.1', PORT: '0', ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  running.add(child);
  return child;
}

/**
 * Read a server's address and keys from its startup lines.
 * @param child The server's process.
 * @returns The running server.
 */
function readStartupLines(child: ChildProcess): Promise<TestServer> {
  let errors = '';
  child.stderr!.on('data', (chunk: Buffer) => { errors += chunk.toString(); });
  const lines = readline.createInterface({ input: child.stdout! });
  const seen = new Map<string, string>();
  return new Promise((resolve, reject) => {
    const fail = (why: string) => reject(new Error(`The server ${why}.\n${errors}`));
    const timer = setTimeout(() => fail(`printed no startup lines in ${STARTUP_TIMEOUT_MS} ms`), STARTUP_TIMEOUT_MS);
    child.once('exit', (code, signal) => fail(`exited (${signal ?? code}) before it was ready`));
    child.once('error', (error) => fail(`could not start: ${error.message}`));
    lines.on('line', (line) => {
      const match = /^(Listening on|Player URL:|Game Master URL:) (\S+)$/.exec(line);
      if (match) seen.set(match[1], match[2]);
      if (seen.size < 3) return;
      clearTimeout(timer);
      resolve({
        base: seen.get('Listening on')!,
        playerKey: lastPathPart(seen.get('Player URL:')!),
        gameMasterKey: lastPathPart(seen.get('Game Master URL:')!),
        stderr: () => errors,
      });
    });
  });
}

/**
 * The last part of a URL's path, where the startup lines put the keys.
 * @param url The URL.
 * @returns Its last path segment.
 */
function lastPathPart(url: string): string {
  return new URL(url).pathname.split('/').pop()!;
}

/**
 * Stop every server the test started with SIGTERM, and wait for each to exit,
 * so a server that writes coverage data on exit gets to.
 */
export async function stopServers(): Promise<void> {
  const stopping = [...running].map(async (child) => {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = once(child, 'exit');
      child.kill('SIGTERM');
      await exited;
    }
    running.delete(child);
  });
  await Promise.all(stopping);
}
