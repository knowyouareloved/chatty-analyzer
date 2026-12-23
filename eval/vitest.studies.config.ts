import { defineConfig } from 'vitest/config';

// `npm run studies -w eval`: the research behind the reply helper (style, evidence, moments,
// safety). Each file prints its tables and writes eval/results/study-*.json. Add a name to run
// one: `npm run studies -w eval -- style`.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['studies/**/*.study.ts'],
    testTimeout: 1_800_000,
    disableConsoleIntercept: true,
    fileParallelism: false,
  },
});
