import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { testFiles } from './harness/ported.js';

const suiteDir = path.dirname(fileURLToPath(import.meta.url));
const portedList = fs.readFileSync(path.join(suiteDir, 'ported.txt'), 'utf-8');

export default defineConfig({
  test: {
    include: testFiles(process.env.LANCADE_SERVER, portedList, suiteDir),
    // The ported list may be empty.
    passWithNoTests: true,
    // Each case starts its own server, which under load takes seconds.
    testTimeout: 30_000,
    globalSetup: ['harness/global-setup.ts'],
    setupFiles: ['harness/setup.ts'],
    // Each case's payload shapes are only ever written from Node; other servers compare with them.
    snapshotEnvironment: process.env.LANCADE_SERVER ? 'harness/compare-only.ts' : undefined,
  },
});
