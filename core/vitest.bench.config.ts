import { defineConfig } from 'vitest/config';

// `npm run bench -w core`: runs bench/*.bench.ts once, in one Node process with gc exposed so
// memory can be measured, and lets the benchmark print straight to the terminal.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['bench/**/*.bench.ts'],
    testTimeout: 600_000,
    disableConsoleIntercept: true,
    pool: 'forks',
    execArgv: ['--expose-gc'],
    fileParallelism: false,
  },
});
