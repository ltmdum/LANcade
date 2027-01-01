import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig(({ mode }) => {
  // `--mode load` (`npm run test:load`) runs only the scripted players' test, which plays on the desktop program's
  // real time: a test host's clock moves only when a case moves it.
  const onLoad = mode === 'load';
  if (mode !== 'test' && !onLoad) throw new Error(`The API suite has no mode ${mode}: leave it out, or run --mode load.`);
  return {
    test: {
      include: onLoad ? ['load/load.test.ts'] : ['**/*.test.ts'],
      exclude: onLoad ? configDefaults.exclude : [...configDefaults.exclude, 'load/**'],
      // Each case starts its own server, which under load takes seconds.
      testTimeout: 30_000,
      globalSetup: ['harness/global-setup.ts'],
      setupFiles: ['harness/setup.ts'],
    },
  };
});
