import { configDefaults, defineConfig } from 'vitest/config';
import { NODE_SERVER, serverCommand } from './harness/server.js';

const onNode = serverCommand() === NODE_SERVER;

export default defineConfig({
  test: {
    include: ['**/*.test.ts'],
    // load/ runs only on Node: its test times Node's real-time server, as a test host's clock moves only when a case
    // moves it. The C++ server is timed by hand, running the scripted players against the chip or the desktop program.
    exclude: onNode ? configDefaults.exclude : [...configDefaults.exclude, 'load/**'],
    // Each case starts its own server, which under load takes seconds.
    testTimeout: 30_000,
    globalSetup: ['harness/global-setup.ts'],
    setupFiles: ['harness/setup.ts'],
    // Each case's payload shapes are only ever written from Node; other servers compare with them.
    snapshotEnvironment: onNode ? undefined : 'harness/compare-only.ts',
  },
});
