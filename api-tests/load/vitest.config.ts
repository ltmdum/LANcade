import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// The scripted players' run (`npm run load`): only `main.ts`, with the payload types every reply is
// checked against, and no time limit. `npm run test:load` runs only `load.test.ts`, a short run.
export default defineConfig({
  test: {
    root: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'),
    include: ['load/main.ts'],
    globalSetup: ['harness/global-setup.ts'],
    testTimeout: 0,
  },
});
