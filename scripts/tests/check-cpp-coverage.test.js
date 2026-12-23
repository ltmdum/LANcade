import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { describe, it, expect } from 'vitest';

const MINIMUMS = { lines: 85, functions: 90, branches: 70, regions: 61 };

/**
 * Runs the coverage check on a summary as `llvm-cov export -summary-only` writes it, against a
 * temporary copy of the minimums.
 * @param {Record<string, number>} percents Each metric's percentage.
 * @param {{ CI?: string }} ci `CI`, which stops the minimums from being raised.
 * @returns {{ status: number | null, stdout: string, minimums: Record<string, number> }} Its exit
 *   code, what it printed, and the minimums file afterwards.
 */
function checkCoverage(percents, ci) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cpp-coverage-'));
  const totals = Object.fromEntries(Object.entries(percents).map(([metric, percent]) => [metric, { percent }]));
  fs.writeFileSync(path.join(dir, 'summary.json'), JSON.stringify({ data: [{ totals }] }));
  fs.writeFileSync(path.join(dir, 'minimums.json'), JSON.stringify(MINIMUMS));
  const env = { ...process.env, ...ci };
  if (!ci.CI) delete env.CI;
  const script = path.join(import.meta.dirname, '..', 'check-cpp-coverage.js');
  const args = ['--summary', path.join(dir, 'summary.json'), '--minimums', path.join(dir, 'minimums.json')];
  const { status, stdout, stderr } = spawnSync(process.execPath, [script, ...args], { env, encoding: 'utf-8' });
  return { status, stdout: stdout + stderr, minimums: JSON.parse(fs.readFileSync(path.join(dir, 'minimums.json'), 'utf-8')) };
}

describe('the C++ coverage check', () => {
  it('fails each metric below its minimum, and changes no minimum when CI is set', () => {
    const { status, stdout, minimums } = checkCoverage({ lines: 84.99, functions: 90, branches: 75, regions: 60 }, { CI: 'true' });

    expect(status).toBe(1);
    expect(stdout).toContain('lines: 84.99% is below its minimum, 85%');
    expect(stdout).toContain('regions: 60% is below its minimum, 61%');
    expect(stdout).not.toMatch(/(functions|branches): .* is below/);
    expect(minimums).toEqual(MINIMUMS);
  });

  it('raises each minimum that coverage beats, to its percentage rounded down', () => {
    const { status, minimums } = checkCoverage({ lines: 85.129, functions: 90, branches: 70.5, regions: 99.999 }, {});

    expect(status).toBe(0);
    expect(minimums).toEqual({ lines: 85.12, functions: 90, branches: 70.5, regions: 99.99 });
  });
});
