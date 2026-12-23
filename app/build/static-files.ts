import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { narratorBase } from '../src/narrator/client.ts';

// Everything in the built app that is not bundled code: the fictional sample chat, the icons
// DESIGN drew, the web manifest and the service worker. Each has exactly one source in the
// repository and is copied or generated at build time, so nothing can drift.

const repo = (path: string) => fileURLToPath(new URL(`../../${path}`, import.meta.url));

/** reference/examples/sample_chat.txt is made by make_sample.py: two fictional people. */
const SAMPLE = repo('reference/examples/sample_chat.txt');

const ICONS: Record<string, string> = {
  'icons/icon.svg': 'design/brand/icon.svg',
  'icons/icon-180.png': 'design/brand/png/icon-180.png',
  'icons/icon-192.png': 'design/brand/png/icon-192.png',
  'icons/icon-512.png': 'design/brand/png/icon-512.png',
  'icons/icon-maskable-192.png': 'design/brand/png/icon-maskable-192.png',
  'icons/icon-maskable-512.png': 'design/brand/png/icon-maskable-512.png',
};

/** The privacy policy, the terms and the support page (PRODUCT's, in store/pages): pages of
 *  their own next to the app, so they open offline and inside the native shell too. */
const LEGAL = repo('store/pages');
const legalFiles = () => readdirSync(LEGAL).filter((name) => /\.(html|css)$/.test(name)).sort();

/** Paper and ink from design/tokens.css (--bg, light and dark). */
const PAPER = '#f6f3ec';
const INK = '#151412';

export const MANIFEST = {
  name: 'RUMU',
  short_name: 'RUMU',
  description: 'Reads your chat on your own device and shows you the numbers. Nothing is uploaded.',
  // Relative, so the app installs correctly from any path it is served under.
  id: './',
  start_url: './',
  scope: './',
  display: 'standalone',
  orientation: 'any',
  background_color: PAPER,
  theme_color: PAPER,
  lang: 'en',
  dir: 'ltr',
  categories: ['lifestyle', 'utilities'],
  icons: [
    { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: 'icons/icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
    { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
} as const;

/**
 * The built page's Content-Security-Policy (a <meta>, since GitHub Pages sets no headers).
 * It turns "nothing leaves this device unless you agreed" from a habit of the code into a
 * rule the browser enforces: scripts, workers, styles and images from this origin only, no
 * eval, no form posts, and requests only to this origin plus, when a narrator backend is
 * configured at build time, exactly that backend's origin and no other. `style-src` allows
 * inline styles because React writes `style` attributes (the charts' sizes and the design
 * tokens set per element); there is no inline script anywhere.
 * Not applied by the dev server, whose hot reload needs inline scripts.
 */
export function contentSecurityPolicy(narratorOrigin: string | null = null): string {
  return [
    "default-src 'self'",
    "script-src 'self'",
    "worker-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    narratorOrigin ? `connect-src 'self' ${narratorOrigin}` : "connect-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'none'",
  ].join('; ');
}

/** The policy of a build with no backend configured: this origin and nothing else. */
export const CONTENT_SECURITY_POLICY = contentSecurityPolicy();

/**
 * The origin the page may send the narrative request to, from the build's VITE_RUMU_API.
 * Null when none is configured. A value that is set but is not a plain http(s) address stops
 * the build: shipping an app that silently has no narrator, or one that allows a mistyped
 * host, are both worse than a failed build.
 */
export function narratorOriginFor(configured: string | undefined): string | null {
  if ((configured ?? '').trim() === '') return null;
  const base = narratorBase(configured);
  if (!base) throw new Error(`VITE_RUMU_API is set to "${configured}", which is not a plain http(s) address.`);
  return new URL(base).origin;
}

/** Files the service worker keeps for offline use: everything the build wrote except source
 *  maps and the worker script itself. */
export function shellList(fileNames: readonly string[]): string[] {
  return fileNames.filter((name) => !name.endsWith('.map') && name !== 'sw.js').sort();
}

export function renderServiceWorker(template: string, shell: readonly string[], version: string): string {
  return template.replace('__VERSION__', version).replace('/* __SHELL__ */ []', JSON.stringify(shell));
}

export function staticFiles(): Plugin {
  let narratorOrigin: string | null = null;
  return {
    name: 'rumu-static-files',

    configResolved(config) {
      narratorOrigin = narratorOriginFor(config.env.VITE_RUMU_API as string | undefined);
    },

    // Dev: serve the same files from their sources (no service worker in dev).
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const path = request.url?.split('?')[0] ?? '';
        const name = path.replace(/^\/+/, '');
        if (name === 'sample_chat.txt') {
          response.setHeader('Content-Type', 'text/plain; charset=utf-8');
          response.end(readFileSync(SAMPLE));
        } else if (name === 'manifest.webmanifest') {
          response.setHeader('Content-Type', 'application/manifest+json');
          response.end(JSON.stringify(MANIFEST));
        } else if (name.startsWith('legal/') && legalFiles().includes(name.slice(6))) {
          response.setHeader('Content-Type', name.endsWith('.css') ? 'text/css' : 'text/html; charset=utf-8');
          response.end(readFileSync(`${LEGAL}/${name.slice(6)}`));
        } else if (ICONS[name]) {
          response.setHeader('Content-Type', name.endsWith('.svg') ? 'image/svg+xml' : 'image/png');
          response.end(readFileSync(repo(ICONS[name])));
        } else {
          next();
        }
      });
    },

    transformIndexHtml(_html, ctx) {
      const csp = ctx.server
        ? []
        : [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: contentSecurityPolicy(narratorOrigin) }, injectTo: 'head-prepend' as const }];
      return [
        ...csp,
        { tag: 'link', attrs: { rel: 'manifest', href: './manifest.webmanifest' }, injectTo: 'head' },
        { tag: 'link', attrs: { rel: 'icon', type: 'image/svg+xml', href: './icons/icon.svg' }, injectTo: 'head' },
        { tag: 'link', attrs: { rel: 'apple-touch-icon', href: './icons/icon-180.png' }, injectTo: 'head' },
        { tag: 'meta', attrs: { name: 'theme-color', content: PAPER, media: '(prefers-color-scheme: light)' }, injectTo: 'head' },
        { tag: 'meta', attrs: { name: 'theme-color', content: INK, media: '(prefers-color-scheme: dark)' }, injectTo: 'head' },
        { tag: 'meta', attrs: { name: 'apple-mobile-web-app-capable', content: 'yes' }, injectTo: 'head' },
        { tag: 'meta', attrs: { name: 'mobile-web-app-capable', content: 'yes' }, injectTo: 'head' },
        { tag: 'meta', attrs: { name: 'apple-mobile-web-app-title', content: 'RUMU' }, injectTo: 'head' },
      ];
    },

    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'sample_chat.txt', source: readFileSync(SAMPLE) });
      this.emitFile({ type: 'asset', fileName: 'manifest.webmanifest', source: JSON.stringify(MANIFEST, null, 2) });
      for (const name of legalFiles()) this.emitFile({ type: 'asset', fileName: `legal/${name}`, source: readFileSync(`${LEGAL}/${name}`) });
      for (const [fileName, source] of Object.entries(ICONS)) {
        this.emitFile({ type: 'asset', fileName, source: readFileSync(repo(source)) });
      }
    },

    // After every other file exists, so the list and the version cover the whole build.
    writeBundle: {
      sequential: true,
      order: 'post',
      async handler(options) {
        const { writeFileSync } = await import('node:fs');
        const { join, relative } = await import('node:path');
        const dir = options.dir ?? 'dist';
        const walk = (d: string): string[] =>
          readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
        const files = walk(dir).map((f) => relative(dir, f).split('\\').join('/'));
        const shell = shellList(files);
        const hash = createHash('sha256');
        for (const name of shell) hash.update(name).update(readFileSync(join(dir, name)));
        const version = hash.digest('hex').slice(0, 12);
        const template = readFileSync(fileURLToPath(new URL('../src/pwa/sw.template.js', import.meta.url)), 'utf8');
        writeFileSync(join(dir, 'sw.js'), renderServiceWorker(template, shell, version));
      },
    },
  };
}
