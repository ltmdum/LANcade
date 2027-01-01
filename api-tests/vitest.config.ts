import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig(({ mode }) => {
  // `--mode load` (`npm run test:load`) runs only the scripted players' test, which plays on the desktop program's
  // real time: a test host's clock moves only when a case moves it.
  const loadOnly = mode === 'load';
  if (mode !== 'test' && !loadOnly) throw new Error(`The API suite has no mode ${mode}: leave it out, or run --mode load.`);
  const files = loadOnly
    ? { include: ['load/load.test.ts'] }
    : { include: ['**/*.test.ts'], exclude: [...configDefaults.exclude, 'load/**'] };
  return {
    test: {
      ...files,
      // Each case starts its own server, which under load takes seconds.
      testTimeout: 30_000,
      globalSetup: ['harness/global-setup.ts'],
      setupFiles: ['harness/setup.ts'],
    },
  };
});
