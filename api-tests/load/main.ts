// The scripted players' run, as `npm run load -w api-tests` starts it, set up by `LOAD_*` environment
// variables (README.md beside it). vitest runs it, as the API suite's helpers need, with no time limit,
// and fails it when the summary's verdict does.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { runLoad, type LoadOptions } from './run.js';

/** The most players one laptop joins: the event streams the server allows one device. */
const MOST_PLAYERS = 5;

/** A soak run's length, in minutes. */
const SOAK_MINUTES = 480;

/** Where the CSVs and summaries go unless `LOAD_OUT` says. */
const RESULTS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'results');

/**
 * A whole number from an environment variable.
 * @param value The variable's value.
 * @param fallback Its value when unset.
 * @param name The variable, for the error.
 * @returns The number.
 * @throws If it isn't a whole number of at least 0.
 */
function wholeNumber(value: string | undefined, fallback: number, name: string): number {
  const number = value === undefined || value === '' ? fallback : Number(value);
  if (!Number.isInteger(number) || number < 0) throw new Error(`${name} must be a whole number, not ${value}.`);
  return number;
}

/**
 * The run's setup, from the environment.
 * @param env The environment.
 * @returns The setup.
 * @throws If `LOAD_PLAYER_URL` is unset, or `LOAD_PLAYERS` isn't 1 to 5.
 */
function optionsFrom(env: NodeJS.ProcessEnv): LoadOptions {
  if (!env.LOAD_PLAYER_URL) throw new Error("Set LOAD_PLAYER_URL to the server's Player URL.");
  const players = wholeNumber(env.LOAD_PLAYERS, MOST_PLAYERS, 'LOAD_PLAYERS');
  if (players < 1 || players > MOST_PLAYERS) throw new Error(`LOAD_PLAYERS must be 1 to ${MOST_PLAYERS}.`);
  const outDir = path.resolve(env.LOAD_OUT || RESULTS_DIR);
  fs.mkdirSync(outDir, { recursive: true });
  return {
    playerUrl: env.LOAD_PLAYER_URL,
    gameMasterUrl: env.LOAD_GAME_MASTER_URL || undefined,
    players,
    waitFor: wholeNumber(env.LOAD_WAIT_FOR, players, 'LOAD_WAIT_FOR'),
    durationMs: wholeNumber(env.LOAD_MINUTES, SOAK_MINUTES, 'LOAD_MINUTES') * 60_000,
    outDir,
    tag: env.LOAD_TAG || crypto.randomBytes(2).toString('hex'),
  };
}

it('plays the scripted players against the server, within the thresholds', async () => {
  const { csvPath, summaryPath, summary } = await runLoad(optionsFrom(process.env));
  console.log(`${summary}\nCSV: ${csvPath}\nSummary: ${summaryPath}`);
  expect(summary).toMatch(/^Verdict: pass$/m);
});
