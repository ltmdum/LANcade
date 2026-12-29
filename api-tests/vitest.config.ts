import { configDefaults, defineConfig } from 'vitest/config';
import { NODE_SERVER } from './harness/server.js';

export default defineConfig(({ mode }) => {
  // `--mode node` (`npm run test:node`) runs the suite against Node's test server.
  const onNode = mode === 'node';
  if (mode !== 'test' && !onNode) throw new Error(`The API suite has no mode ${mode}: leave it out, or run --mode node.`);
  return {
    test: {
      include: ['**/*.test.ts'],
      env: onNode ? { LANCADE_SERVER: NODE_SERVER } : {},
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
  };
});
