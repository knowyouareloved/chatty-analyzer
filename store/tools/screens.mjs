// The App Store screenshots and the README's pictures, taken from the real app:
//   node store/tools/screens.mjs [--langs=en,es,ja] [--only=store|docs] [--api=https://…] [--origin=https://…]
// The app is built with a backend address that exists nowhere (api.rumu.example); this script
// answers in its place with the hand-written drafts of drafts.mjs, after the real checker has
// accepted them for exactly the request the app sent. Everything else on the pictures is the app at
// work on a fictional chat from eval/. Needs Playwright, like app/tests.
//
// With --api the drafts come from a real backend instead (one paid request per language), and what the
// app makes of them is what the pictures show. --origin is a web address the backend allows.
// Do this before the pictures go to the store.
//
// Sizes: VERIFY in App Store Connect Help, "Screenshot specifications". From memory, one set for
// the 6.9 inch iPhone (1320 x 2868) is enough and Apple scales it for smaller ones.
import { mkdirSync, rmSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadPlaywright } from '../../app/tests/playwright.mjs';
import { serve } from '../../app/tests/serve.mjs';
import { LANGS, passes, scene } from './scenes.mjs';

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const args = process.argv.slice(2);
const flag = (name, all) => (args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? all).split(',');
const only = flag('only', 'store,docs');
const real = args.find((a) => a.startsWith('--api='))?.slice(6).replace(/\/+$/, '');
const ORIGIN = args.find((a) => a.startsWith('--origin='))?.slice(9) ?? 'https://knowyouareloved.github.io';
const API = real ?? 'https://api.rumu.example';
const PHONE = { width: 440, height: 956, scale: 3 }; // 1320 x 2868
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET, POST' };

const dist = at('../../app/node_modules/.rumu-store');
process.env.VITE_RUMU_API = API;
process.env.NODE_ENV = 'production';
const { build } = await import('vite');
await build({ root: at('../../app'), mode: 'production', logLevel: 'error', build: { outDir: dist, emptyOutDir: true } });
const app = await serve(dist, '/rumu/');
const playwright = await loadPlaywright();
if (!playwright) throw new Error('Playwright is not available.');
const browser = await playwright.chromium.launch();

/** Opens the app with the fictional chat already in it. */
async function open(s, { width, height, scale, scheme = 'light' }) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, locale: s.locale, colorScheme: scheme, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date(s.now));
  page.on('pageerror', (e) => { throw e; });
  await context.route(`${API}/**`, async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    if (request.url().endsWith('/v1/health')) return route.fulfill({ json: { ok: true, v: 1, features: { narrative: true, replies: true, screenshot: true } }, headers: CORS });
    if (real) {
      // The page is served from this machine, which the backend does not allow: ask in its name.
      const response = await fetch(request.url(), { method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGIN }, body: request.postData() });
      const body = await response.text();
      if (!response.ok) throw new Error(`${s.lang}: the backend answered ${response.status}: ${body.slice(0, 200)}`);
      return route.fulfill({ status: 200, contentType: 'application/json', body, headers: CORS });
    }
    const asked = JSON.parse(request.postData());
    if (!passes(s.answer, asked)) throw new Error(`${s.lang}: the checker refuses a hand-written draft for the request the app sent`);
    return route.fulfill({ json: { v: 1, replies: s.answer, model: 'hand-written', usage: { input_tokens: 0, output_tokens: 0 } }, headers: CORS });
  });
  await page.goto(app.url);
  await page.locator('input[type="checkbox"]').check();
  await page.locator('button[type="submit"]').click();
  await page.goto(`${app.url}#/import`);
  await page.locator('input[type="file"]').first().setInputFiles({ name: 'chat.txt', mimeType: 'text/plain', buffer: Buffer.from(s.file) });
  await page.locator('.choice', { hasText: s.names.you }).click();
  await page.locator('button[type="submit"]').click();
  await page.locator('.stats').waitFor({ timeout: 60_000 });
  // Nothing that comes and goes on a picture: no hover, and not the "works offline" notice.
  const settle = async () => {
    await page.mouse.move(0, 0);
    await page.evaluate(() => document.fonts.ready);
    await page.locator('.banner--good').waitFor({ state: 'hidden', timeout: 30_000 });
    await page.waitForTimeout(250);
  };
  const go = async (hash) => { await page.goto(app.url + hash); await settle(); };
  const top = (selector, gap = 16) => page.evaluate(([sel, g]) => { const e = document.querySelector(sel); window.scrollTo(0, e ? e.getBoundingClientRect().top + window.scrollY - g : 0); }, [selector, gap]);
  const write = async (text, note) => {
    await go('#/reply');
    await page.locator('[data-reply="ready"]').waitFor();
    await page.locator('textarea').first().fill(text);
    if (note) {
      await page.locator('.quiet-link').last().click();
      await page.locator('input.field__input').first().fill(note);
    }
    await page.locator('form button[type="submit"]').click();
  };
  return { page, context, go, settle, top, write };
}

/** The five moments, in the order a person meets them. Each leaves the page ready for its picture. */
const MOMENTS = {
  numbers: async (v) => { await v.go('#/'); await v.page.locator('.stats').waitFor(); await v.settle(); },
  report: async (v) => { await v.go('#/'); await v.page.locator('[data-part="balance"]').click(); await v.page.locator('.report').waitFor(); await v.settle(); },
  preview: async (v, s) => { await v.write(s.incoming, s.note); await v.page.locator('[data-preview]').waitFor(); await v.settle(); },
  drafts: async (v) => { await v.page.locator('[data-agree]').click(); await v.page.locator('[data-answer="done"]').waitFor(); await v.settle(); await v.top('h1'); },
  stop: async (v, s) => { await v.write(s.refusal); await v.page.locator('[data-stop]').waitFor(); await v.settle(); },
};
const STORE = ['numbers', 'drafts', 'preview', 'stop', 'report'];

/** A caption over the picture of the app, on the app's own paper. */
async function compose(s, name, shot, out) {
  const context = await browser.newContext({ viewport: { width: PHONE.width, height: PHONE.height }, deviceScaleFactor: PHONE.scale });
  const page = await context.newPage();
  const [title, line] = s.captions[name];
  await page.setContent(`<!doctype html><html lang="${s.lang}"><head><meta charset="utf-8"><style>
    * { box-sizing: border-box; margin: 0; }
    body { width: ${PHONE.width}px; height: ${PHONE.height}px; overflow: hidden; background: #24327a; color: #fffdf8; font-family: ui-sans-serif, system-ui, "Inter", "Noto Sans CJK JP", "Noto Sans JP", sans-serif; }
    header { height: 156px; padding: 38px 28px 0; text-align: center; }
    h1 { font-size: 30px; line-height: 36px; font-weight: 600; letter-spacing: ${s.lang === 'ja' ? 0 : '-0.01em'}; text-wrap: balance; word-break: auto-phrase; }
    p { margin-top: 10px; font-size: 17px; line-height: 24px; color: #c5ccf7; text-wrap: balance; word-break: auto-phrase; }
    img { display: block; width: 376px; margin: 0 auto; border-radius: 30px 30px 0 0; }
  </style></head><body><header><h1>${title}</h1><p>${line}</p></header><img src="data:image/png;base64,${shot.toString('base64')}"></body></html>`);
  await page.waitForTimeout(150);
  await page.screenshot({ path: out, type: 'jpeg', quality: 92 });
  await context.close();
}

try {
  for (const lang of flag('langs', LANGS.join(','))) {
    const s = scene(lang);
    if (only.includes('store')) {
      const dir = at(`../screenshots/${lang}/`);
      mkdirSync(dir, { recursive: true });
      // 376 points wide in the composition, taken at the width of an ordinary phone.
      const view = await open(s, { width: 390, height: 836, scale: 3 });
      const shots = {};
      for (const name of ['numbers', 'report', 'preview', 'drafts', 'stop']) {
        await MOMENTS[name](view, s);
        shots[name] = await view.page.screenshot();
      }
      for (const [i, name] of STORE.entries()) {
        const out = `${dir}${i + 1}-${name}.jpg`;
        await compose(s, name, shots[name], out);
        console.log(`${lang} ${name} ${Math.round(statSync(out).size / 1024)} KB`);
      }
      await view.context.close();
    }
    if (only.includes('docs') && lang === 'en') {
      const view = await open(s, { width: 390, height: 844, scale: 2 });
      const save = (name) => view.page.screenshot({ path: at(`../../docs/screens/${name}.png`) });
      await view.go('#/reply'); await view.page.locator('[data-reply="ready"]').waitFor(); await view.page.locator('textarea').first().fill(s.incoming); await save('reply');
      await MOMENTS.preview(view, s); await save('reply-preview');
      await MOMENTS.drafts(view); await save('reply-drafts');
      await MOMENTS.stop(view, s); await save('reply-stop');
      // The sample that comes with the app is the longer chat, and has something to take seriously.
      await view.go('#/start'); await view.page.locator('[data-door="sample"]').click();
      await view.page.locator('.card--warn').waitFor({ timeout: 60_000 }); await view.settle(); await save('overview');
      await view.page.locator('[data-part="balance"]').click(); await view.page.locator('.report').waitFor(); await view.settle(); await save('report-balance');
      await view.context.close();
    }
  }
} finally {
  await browser.close();
  await app.close();
  rmSync(dist, { recursive: true, force: true });
}
