#!/usr/bin/env node

/**
 * Checks the C++ server's coverage against the minimums in server/coverage-minimums.json, and
 * raises each minimum that coverage beats unless CI is set, as vitest's autoUpdate does. The
 * coverage is Clang's source-based coverage of server/src/ and server/capi/, by lines, functions,
 * branches and regions: llvm-profdata-18 merges every profile the coverage build's processes wrote
 * to server/build/coverage/profiles/ (Catch2's and each API-suite server's), and llvm-cov-18
 * measures it over the Catch2 binary and the test host.
 *
 *   node scripts/check-cpp-coverage.js [--summary <llvm-cov export -summary-only JSON>] [--minimums <file>]
 */

import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { parseArgs } from 'util';

const SERVER = path.join(import.meta.dirname, '..', 'server');
const BUILD = path.join(SERVER, 'build', 'coverage');
const METRICS = ['lines', 'functions', 'branches', 'regions'];

/**
 * Runs a tool, exiting with its output if it fails.
 * @param {string} command The tool.
 * @param {string[]} args Its arguments.
 * @param {'pipe' | 'inherit'} stdout Whether to keep its output or print it.
 * @returns {string} What it printed, when kept.
 */
function run(command, args, stdout) {
  const { status, error, stdout: output } = spawnSync(command, args, { stdio: ['ignore', stdout, 'inherit'], encoding: 'utf-8', maxBuffer: 1 << 28 });
  if (status !== 0) {
    console.error(`${command} failed${error ? `: ${error.message} (it comes with llvm-18)` : ''}`);
    process.exit(1);
  }
  return output;
}

/**
 * Merges the coverage build's profiles, prints each file's coverage, and measures the totals.
 * @returns {object} The summary `llvm-cov export -summary-only` writes.
 */
function measure() {
  const profiles = path.join(BUILD, 'profiles');
  const files = fs.existsSync(profiles) ? fs.readdirSync(profiles).filter((file) => file.endsWith('.profraw')) : [];
  if (files.length === 0) {
    console.error(`No profiles in ${profiles}: run npm run test:coverage -w server.`);
    process.exit(1);
  }
  const merged = path.join(BUILD, 'coverage.profdata');
  run('llvm-profdata-18', ['merge', '-sparse', '-o', merged, ...files.map((file) => path.join(profiles, file))], 'inherit');
  const sources = ['src', 'capi'].map((dir) => path.join(SERVER, dir)).filter((dir) => fs.existsSync(dir));
  const args = ['-debuginfod=false', '-instr-profile', merged, path.join(BUILD, 'tests', 'lancade_tests'),
    '-object', path.join(BUILD, 'test-host', 'lancade-test-server'), ...sources];
  run('llvm-cov-18', ['report', ...args], 'inherit');
  return JSON.parse(run('llvm-cov-18', ['export', '-summary-only', ...args], 'pipe'));
}

/**
 * A percentage rounded down to two decimals, so a minimum set from it never exceeds it.
 * @param {number} percent The percentage.
 * @returns {number} It, rounded down.
 */
function roundDown(percent) {
  return Math.floor(Math.round(percent * 1e6) / 1e4) / 100;
}

const { values } = parseArgs({ options: { summary: { type: 'string' }, minimums: { type: 'string' } } });
const minimumsFile = values.minimums ?? path.join(SERVER, 'coverage-minimums.json');
const summary = values.summary ? JSON.parse(fs.readFileSync(values.summary, 'utf-8')) : measure();
const { totals } = summary.data[0];
const minimums = JSON.parse(fs.readFileSync(minimumsFile, 'utf-8'));
const below = [];
const raised = [];
for (const metric of METRICS) {
  const percent = roundDown(totals[metric].percent);
  console.log(`${metric.padEnd(10)} ${percent}% (minimum ${minimums[metric]}%)`);
  if (totals[metric].percent < minimums[metric]) below.push(`${metric}: ${percent}% is below its minimum, ${minimums[metric]}%`);
  if (percent > minimums[metric] && !process.env.CI) {
    raised.push(`${metric} ${minimums[metric]} → ${percent}`);
    minimums[metric] = percent;
  }
}
if (raised.length > 0) {
  fs.writeFileSync(minimumsFile, `${JSON.stringify(minimums, null, 2)}\n`);
  console.log(`Raised in ${path.relative(path.join(SERVER, '..'), minimumsFile)} (commit it): ${raised.join(', ')}`);
}
for (const line of below) console.error(line);
if (below.length > 0) process.exit(1);
