import { defineConfig } from 'vitest/config';

// `npm run eval`: runs run/eval.run.ts once and lets it print its table straight to the
// terminal. vitest is used as the TypeScript runner, as for the core's benchmark.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['run/**/*.run.ts'],
    testTimeout: 600_000,
    disableConsoleIntercept: true,
    fileParallelism: false,
  },
});
