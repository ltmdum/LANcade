#!/usr/bin/env node

/**
 * Checks that every case of the old backend tests, frozen in backend/inventory/snapshot.json, is
 * carried over. The old test file backend/src/<path>.test.ts has the inventory file
 * backend/inventory/<path>.json, which maps each of its cases to one of:
 *   ["<file under api-tests/> > <test name>", "catch2: <test name>", ...]: the tests it became
 *   "dropped: <reason>": a case that checks only Node internals, or
 *     "dropped: unreachable over HTTP: <why>": one no request can reach
 *   "pending": a Catch2 test that a later C++ port writes, for pure logic or one specific random pick
 * Fails on a case with no entry or a wrong one, a test that doesn't exist (Catch2 names only
 * when --catch2 lists the Catch2 tests), and an entry or a file for no old case. Inventory files
 * not written yet and pending cases are listed, and fail only with --strict.
 *
 *   node scripts/check-inventory.js [--strict] [--catch2 <file of Catch2 test names, one per line>]
 */

import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { parseArgs } from 'util';
import { checkInventory } from './inventory.js';

const API_TESTS = path.join(import.meta.dirname, '..', 'api-tests');

/**
 * Lists the API suite's tests with `vitest list --json`, for the default server whatever the
 * caller's `LANCADE_SERVER`: every file but `load/`, which no inventory names.
 * @returns {string} The list.
 */
function listApiSuite() {
  const env = { ...process.env };
  delete env.LANCADE_SERVER;
  const { status, stdout, stderr } = spawnSync('npx', ['vitest', 'list', '--json'], { cwd: API_TESTS, env, encoding: 'utf-8' });
  if (status !== 0) {
    console.error(`vitest list failed in api-tests/:\n${stderr}`);
    process.exit(1);
  }
  return stdout;
}

// --inventory and --api-list (a saved `vitest list --json`) stand in for the real ones in tests.
const { values } = parseArgs({
  options: {
    strict: { type: 'boolean' },
    catch2: { type: 'string' },
    inventory: { type: 'string' },
    'api-list': { type: 'string' },
  },
});
const dir = values.inventory ?? path.join(import.meta.dirname, '..', 'backend', 'inventory');
const apiList = JSON.parse(values['api-list'] ? fs.readFileSync(values['api-list'], 'utf-8') : listApiSuite());
const api = new Set(apiList.map(({ file, name }) => `${path.relative(API_TESTS, file)} > ${name}`));
const catch2 = values.catch2 && new Set(fs.readFileSync(values.catch2, 'utf-8').split('\n').filter(Boolean));
const { gaps, notCarriedOver } = checkInventory(dir, { api, catch2 });
for (const line of [...notCarriedOver, ...gaps]) console.log(line);
if (gaps.length > 0 || (values.strict && notCarriedOver.length > 0)) process.exit(1);
