import { defineConfig } from 'vitest/config';

// The core has no DOM: tests run in plain Node, the same code runs in a browser and a worker.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
