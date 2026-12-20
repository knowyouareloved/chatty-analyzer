import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

const SAMPLE_SOURCE = fileURLToPath(new URL('../reference/examples/sample_chat.txt', import.meta.url));

/**
 * Ships the fictional sample chat with the app as `sample_chat.txt`. The one source is
 * reference/examples/sample_chat.txt (made by reference/examples/make_sample.py, synthetic
 * people); it is copied at build time and served straight from there in dev, so the app has
 * no second copy that could drift.
 */
function sampleChat(): Plugin {
  return {
    name: 'rumu-sample-chat',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (request.url?.split('?')[0]?.endsWith('/sample_chat.txt')) {
          response.setHeader('Content-Type', 'text/plain; charset=utf-8');
          response.end(readFileSync(SAMPLE_SOURCE));
          return;
        }
        next();
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'sample_chat.txt', source: readFileSync(SAMPLE_SOURCE) });
    },
  };
}

// The app is served from a sub-path on GitHub Pages (/<repo>/) and, later, from inside a
// native wrapper (file-like origin). A relative base makes every asset URL work in both,
// and the hash router keeps navigation independent of the path the app is mounted at.
export default defineConfig({
  base: './',
  plugins: [sampleChat()],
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
    include: ['src/**/*.test.{ts,tsx}'],
    css: false,
  },
});
