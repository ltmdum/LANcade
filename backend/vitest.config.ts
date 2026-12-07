import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      // Derive coverage from the source AST so merged results are stable across runs.
      experimentalAstAwareRemapping: true,
      include: ['src/**/*.ts'],
      exclude: ['src/**/tests/**', 'src/**/*.test.ts', 'src/**/*.d.ts'],
      reporter: ['text-summary', 'html'],
      thresholds: {
        // Raised automatically by local coverage runs; CI only enforces them.
        autoUpdate: !process.env.CI,
        statements: 78.66,
        branches: 71.22,
        functions: 83.63,
        lines: 79.38,
      },
    },
  },
});