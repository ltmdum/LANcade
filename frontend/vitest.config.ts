import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: 'happy-dom',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    setupFiles: ['./src/test-setup.ts'],
    coverage: {
      provider: 'v8',
      // Derive coverage from the source AST so merged results are stable across runs.
      experimentalAstAwareRemapping: true,
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/**/tests/**',
        'src/**/*.test.{ts,tsx}',
        'src/**/*.d.ts',
        'src/test-setup.ts',
      ],
      reporter: ['text-summary', 'html'],
      thresholds: {
        // Raised automatically by local coverage runs; CI only enforces them.
        autoUpdate: !process.env.CI,
        statements: 68.75,
        branches: 68.77,
        functions: 70.27,
        lines: 69.39,
      },
    },
  },
});