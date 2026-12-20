import { defineConfig } from 'vitest/config';
import { staticFiles } from './build/static-files.ts';

// The app is served from a sub-path on GitHub Pages (/<repo>/) and, later, from inside a
// native wrapper (file-like origin). A relative base makes every asset URL work in both,
// and the hash router keeps navigation independent of the path the app is mounted at.
export default defineConfig({
  base: './',
  plugins: [staticFiles()],
  build: {
    target: 'es2022',
    sourcemap: true,
    // One readable chunk for the app, one for the worker; nothing to lazy-load in section 1.
    chunkSizeWarningLimit: 600,
  },
  worker: {
    format: 'es',
  },
  server: {
    port: 5173,
    strictPort: false,
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'build/**/*.test.ts'],
    css: false,
  },
});
