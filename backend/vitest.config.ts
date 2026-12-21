import { defineConfig } from 'vitest/config';

// The Worker is tested in plain Node: its bindings are hand-written fakes, no network is used.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
