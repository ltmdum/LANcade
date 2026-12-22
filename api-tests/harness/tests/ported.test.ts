import { describe, it, expect } from 'vitest';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { testFiles } from '../ported.js';

/** The API suite's folder, which the ported list's paths are relative to. */
const SUITE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

describe('which API-suite files run', () => {
  it('runs every file against Node', () => {
    expect(testFiles(undefined, '', SUITE_DIR)).toEqual(['**/*.test.ts']);
  });

  it('runs only the files on the ported list against the server LANCADE_SERVER names', () => {
    const list = 'harness/tests/harness.test.ts\nplugins/heartbeat-route.test.ts\n';

    expect(testFiles('lancade-test-server', list, SUITE_DIR)).toEqual([
      'harness/tests/harness.test.ts',
      'plugins/heartbeat-route.test.ts',
    ]);
  });

  it('refuses a ported list that is out of order or names a missing file', () => {
    expect(() => testFiles('lancade-test-server', 'plugins/heartbeat-route.test.ts\nharness/tests/harness.test.ts\n', SUITE_DIR))
      .toThrow('harness/tests/harness.test.ts');
    expect(() => testFiles('lancade-test-server', 'plugins/missing.test.ts\n', SUITE_DIR)).toThrow('plugins/missing.test.ts');
  });
});
