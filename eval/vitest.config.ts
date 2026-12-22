import { defineConfig } from 'vitest/config';

// `npm test -w eval`: the harness's own tests (the chats, the fake narrators, the scores).
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    testTimeout: 60_000,
  },
});
