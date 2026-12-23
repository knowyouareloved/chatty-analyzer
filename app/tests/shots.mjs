// Pictures of every screen and state (tour.mjs), for looking at the app the way a person would:
//   node app/tests/shots.mjs [outDir] [--langs=en,es,ja] [--sizes=phone,small,narrow,desktop]
//        [--schemes=light,dark] [--engines=chromium,firefox,webkit] [--text=200] [--match=draft]
// Builds the app, with the dev server as its backend, into a folder of its own. Not part of CI.

import { mkdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadPlaywright } from './playwright.mjs';
import { serve } from './serve.mjs';
import { tour } from './tour.mjs';

const args = process.argv.slice(2);
const flag = (name, fallback) => (args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? fallback).split(',');
const out = args.find((a) => !a.startsWith('--')) ?? '/tmp/rumu-app/shots';
const [match] = flag('match', '');
const [text] = flag('text', '100');
const SIZES = { phone: [390, 844], small: [360, 740], narrow: [320, 640], desktop: [1280, 800] };
const LOCALE = { en: 'en-GB', es: 'es-ES', ja: 'ja-JP' };

const playwright = await loadPlaywright();
if (!playwright) {
  console.error('Playwright is not available; cannot take pictures.');
  process.exit(1);
}
const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const dist = here('../node_modules/.rumu-shots');
const app = await serve(dist, '/rumu/');
const { startDevServer } = await import(here('../../backend/dev-server.mjs'));
const dev = await startDevServer({ port: 0, mode: 'ok', allowOrigin: app.origin });
process.env.VITE_RUMU_API = dev.origin;
process.env.NODE_ENV = 'production';
const { build } = await import('vite');
await build({ root: here('..'), mode: 'production', logLevel: 'error', build: { outDir: dist, emptyOutDir: true } });
mkdirSync(out, { recursive: true });

try {
  for (const engine of flag('engines', 'chromium')) {
    const browser = await playwright[engine].launch();
    for (const lang of flag('langs', 'en')) {
      for (const size of flag('sizes', 'phone')) {
        for (const scheme of flag('schemes', 'light')) {
          const [width, height] = SIZES[size];
          const context = await browser.newContext({ viewport: { width, height }, colorScheme: scheme, locale: LOCALE[lang], serviceWorkers: 'block' });
          const page = await context.newPage();
          page.on('pageerror', (e) => console.error(`${lang} ${size}: ${e.message}`));
          let n = 0;
          await tour({
            page,
            app,
            dev,
            lang,
            visit: async (name) => {
              n++;
              if (match && !name.includes(match)) return;
              if (text !== '100') await page.evaluate((t) => (document.documentElement.style.fontSize = `${t}%`), text);
              await page.waitForTimeout(150);
              const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
              if (over > 0) console.error(`${lang} ${size} "${name}": scrolls sideways by ${over}px`);
              const file = `${String(n).padStart(2, '0')}-${name.replace(/[^a-z0-9]+/gi, '-')}`;
              await page.screenshot({ path: `${out}/${engine}-${lang}-${size}-${scheme}-${file}.png`, fullPage: !(await page.locator('dialog[open]').count()) });
              if (text !== '100') await page.evaluate(() => (document.documentElement.style.fontSize = ''));
            },
          });
          await context.close();
        }
      }
    }
    await browser.close();
  }
} finally {
  await dev.close();
  await app.close();
  rmSync(dist, { recursive: true, force: true });
}
console.log(`pictures in ${out}`);
