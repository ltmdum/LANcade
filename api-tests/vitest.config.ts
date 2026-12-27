import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['**/*.test.ts'],
    // The scripted players' own test plays on Node's real-time server, whichever server LANCADE_SERVER names.
    exclude: process.env.LANCADE_SERVER ? [...configDefaults.exclude, 'load/**'] : configDefaults.exclude,
    // Each case starts its own server, which under load takes seconds.
    testTimeout: 30_000,
    globalSetup: ['harness/global-setup.ts'],
    setupFiles: ['harness/setup.ts'],
    // Each case's payload shapes are only ever written from Node; other servers compare with them.
    snapshotEnvironment: process.env.LANCADE_SERVER ? 'harness/compare-only.ts' : undefined,
  },
});
