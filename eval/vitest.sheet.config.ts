import { defineConfig } from 'vitest/config';

// `npm run sheet`: runs sheets/sheet.run.ts once and lets it print straight to the
// terminal. vitest is used as the TypeScript runner, as for the core's benchmark.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['sheets/**/*.run.ts'],
    testTimeout: 600_000,
    disableConsoleIntercept: true,
    fileParallelism: false,
  },
});
