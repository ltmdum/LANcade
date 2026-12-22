import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { describe, it, expect } from 'vitest';

const API_TESTS = path.join(import.meta.dirname, '..', '..', 'api-tests');

/** Two old test files, as the snapshot freezes them. */
const SNAPSHOT = {
  'plugins/tests/heartbeat.test.ts': ['heartbeat > answers', 'heartbeat > refuses', 'heartbeat > times out'],
  'shared/tests/scoring.test.ts': ['scoring > counts', 'scoring > caches'],
};

/** The API suite's tests, as `vitest list --json` names them. */
const API_LIST = [
  { file: path.join(API_TESTS, 'plugins/heartbeat.test.ts'), name: 'heartbeat > answers' },
  { file: path.join(API_TESTS, 'plugins/heartbeat.test.ts'), name: 'heartbeat > refuses a wrong key' },
];

/**
 * Makes a temporary directory holding an inventory folder (the snapshot and the inventory files)
 * and `api-list.json`, the API suite's list.
 * @param {Record<string, object>} files Each inventory file's path in the inventory folder, and its entries.
 * @returns {string} The directory.
 */
function inventoryFolder(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'inventory-'));
  for (const [file, entries] of Object.entries({ 'snapshot.json': SNAPSHOT, ...files })) {
    fs.mkdirSync(path.dirname(path.join(dir, 'inventory', file)), { recursive: true });
    fs.writeFileSync(path.join(dir, 'inventory', file), JSON.stringify(entries));
  }
  fs.writeFileSync(path.join(dir, 'api-list.json'), JSON.stringify(API_LIST));
  return dir;
}

/**
 * Runs the CI step that checks the inventory, on a temporary inventory when given one.
 * @param {string[]} args Its options.
 * @param {string} [dir] A directory from `inventoryFolder`.
 * @returns {{ status: number | null, stdout: string }} Its exit code and what it printed.
 */
function checkInventory(args, dir) {
  const script = path.join(import.meta.dirname, '..', 'check-inventory.js');
  const fixture = dir ? ['--inventory', path.join(dir, 'inventory'), '--api-list', path.join(dir, 'api-list.json')] : [];
  const { status, stdout, stderr } = spawnSync(process.execPath, [script, ...fixture, ...args], { encoding: 'utf-8' });
  return { status, stdout: stdout + stderr };
}

describe('the inventory check', () => {
  it('fails each case with a missing or wrong entry, or naming a test that does not exist', () => {
    const dir = inventoryFolder({
      'plugins/tests/heartbeat.json': {
        'heartbeat > answers': ['plugins/heartbeat.test.ts > heartbeat > answers'],
        'heartbeat > times out': 'dropped:',
        'heartbeat > retries': 'pending',
      },
      'shared/tests/scoring.json': {
        'scoring > counts': ['shared/scoring.test.ts > scoring > counts', 'catch2: scoring counts letters', 'catch2: scoring counts twice'],
        'scoring > caches': 'dropped: checks a Node cache',
      },
      'shared/tests/scores.json': {},
    });
    fs.writeFileSync(path.join(dir, 'catch2.txt'), 'scoring counts letters\n');

    const { status, stdout } = checkInventory(['--catch2', path.join(dir, 'catch2.txt')], dir);

    expect(status).toBe(1);
    for (const gap of [
      '"heartbeat > refuses" has no entry',
      '"heartbeat > times out" is not a list of tests, "dropped: <reason>" or "pending"',
      '"heartbeat > retries" is not a case of the old test file',
      '"scoring > counts" names shared/scoring.test.ts > scoring > counts, which does not exist',
      '"scoring > counts" names catch2: scoring counts twice, which does not exist',
      'scores.json: no old test file shared/tests/scores.test.ts in the snapshot',
    ]) expect(stdout).toContain(gap);
    expect(stdout).not.toMatch(/heartbeat > answers|scoring counts letters|scoring > caches/);
  });

  it('reports old files with no inventory file and pending cases, failing them only with --strict', () => {
    const dir = inventoryFolder({
      'plugins/tests/heartbeat.json': {
        // Catch2 names are checked only against a list of Catch2 tests.
        'heartbeat > answers': ['plugins/heartbeat.test.ts > heartbeat > answers', 'catch2: heartbeat answers'],
        'heartbeat > refuses': 'pending',
        'heartbeat > times out': 'dropped: checks a Node timer',
      },
    });

    const normal = checkInventory([], dir);
    const strict = checkInventory(['--strict'], dir);

    for (const { stdout } of [normal, strict]) {
      expect(stdout).toMatch(/shared\/tests\/scoring\.json: not written yet\n/);
      expect(stdout).toMatch(/heartbeat\.json: "heartbeat > refuses" is pending\n/);
      expect(stdout).not.toMatch(/answers|times out/);
    }
    expect(normal.status).toBe(0);
    expect(strict.status).toBe(1);
  });

  it('passes the checked-in inventory against the API suite it lists', () => {
    const { status, stdout } = checkInventory([]);

    expect(stdout).not.toContain('heartbeat-route');
    expect(status).toBe(0);
  }, 60_000); // runs `vitest list` over the whole API suite, which keeps growing
});
