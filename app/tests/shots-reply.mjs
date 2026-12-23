// Screenshots of the reply helper, for looking at it the way a person would:
//   node app/tests/shots-reply.mjs [outDir] [--langs=en,es,ja] [--sizes=phone,small,desktop]
//                                  [--schemes=light,dark] [--engines=chromium]
// Builds the app with the dev server as its backend, into a folder of its own. Not part of CI.

import { mkdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadPlaywright } from './playwright.mjs';
import { serve } from './serve.mjs';

const args = process.argv.slice(2);
const flag = (name, fallback) => (args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? fallback).split(',');
const out = args.find((a) => !a.startsWith('--')) ?? '/tmp/rumu-app/shots-reply';
const SIZES = { phone: [390, 844], small: [360, 740], desktop: [1280, 800] };
const LOCALE = { en: 'en-GB', es: 'es-ES', ja: 'ja-JP' };
const MESSAGE = { en: 'are you coming over tonight?', es: 'vienes a casa esta noche? encontré el sitio de ramen', ja: '今夜うちに来る？あのラーメン屋見つけたよ' };
const REFUSAL = { en: 'please stop texting me', es: 'deja de escribirme por favor', ja: 'もう連絡しないでください' };

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const dist = here('../node_modules/.rumu-shots-reply');
const app = await serve(dist, '/rumu/');
const { startDevServer } = await import(here('../../backend/dev-server.mjs'));
const dev = await startDevServer({ port: 0, mode: 'ok', allowOrigin: app.origin });
process.env.VITE_RUMU_API = dev.origin;
process.env.NODE_ENV = 'production';
const { build } = await import('vite');
await build({ root: here('..'), mode: 'production', logLevel: 'error', build: { outDir: dist, emptyOutDir: true } });
mkdirSync(out, { recursive: true });
const playwright = await loadPlaywright();

try {
  for (const engine of flag('engines', 'chromium')) {
    const browser = await playwright[engine].launch();
    for (const lang of flag('langs', 'en')) {
      for (const size of flag('sizes', 'phone')) {
        for (const scheme of flag('schemes', 'light')) {
          const [width, height] = SIZES[size];
          const context = await browser.newContext({ viewport: { width, height }, colorScheme: scheme, locale: LOCALE[lang] });
          const page = await context.newPage();
          page.on('pageerror', (e) => console.error(`${lang} ${size}: ${e.message}`));
          const shot = async (name, fullPage = true) => {
            await page.waitForTimeout(200);
            const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
            if (over > 0) console.error(`${lang} ${size} ${name}: scrolls sideways by ${over}px`);
            await page.screenshot({ path: `${out}/${engine}-${lang}-${size}-${scheme}-${name}.png`, fullPage });
          };
          const mode = (name) => dev.setMode(name);
          const write = async (text) => {
            await page.goto(app.url + '#/reply');
            await page.locator('[data-reply]:not([data-reply="checking"])').waitFor();
            await page.locator('textarea').fill(text);
          };
          const press = () => page.locator('form button[type="submit"]').click();
          mode('ok');
          await page.goto(app.url);
          await page.locator('input[type="checkbox"]').check();
          await page.locator('button[type="submit"]').click();
          await page.goto(app.url + '#/reply');
          await page.locator('[data-reply="ready"]').waitFor();
          await shot('00-write-no-chat');
          await page.goto(app.url + '#/import');
          await page.locator('.sample button').click();
          await page.locator('.choice').first().waitFor({ timeout: 90_000 });
          await page.locator('.choice').nth(1).click();
          await page.locator('button[type="submit"]').click();
          await page.locator('.stats').waitFor({ timeout: 90_000 });
          await page.goto(app.url + '#/reply');
          await page.locator('[data-reply="ready"]').waitFor();
          await shot('01-write-fold', false);
          await press();
          await shot('02-write-empty');
          await page.locator('[data-chat]').click();
          await shot('03-write-chats', false);
          await page.keyboard.press('Escape');
          await page.locator('.quiet-link').last().click();
          await write(MESSAGE[lang]);
          await shot('04-write-note');
          await press();
          await page.locator('[data-preview]').waitFor();
          await shot('05-preview');
          for (const box of ['style', 'moments']) {
            const toggle = page.locator(`[data-part="${box}"] .part__head input`);
            if (await toggle.count()) await toggle.click();
          }
          await page.locator('[data-raw] summary').click();
          await shot('06-preview-off');
          await page.locator('[data-raw] summary').click();
          for (const box of ['style', 'moments']) {
            const toggle = page.locator(`[data-part="${box}"] .part__head input`);
            if (await toggle.count()) await toggle.click();
          }
          mode('stall-body');
          await page.locator('[data-agree]').click();
          await page.locator('[data-answer="sending"]').waitFor();
          await shot('07-wait');
          await page.locator('[data-answer="sending"] .btn--quiet').click();
          await page.locator('[data-answer="stopped"]').waitFor();
          await shot('08-stopped');
          mode('ok');
          await page.locator('[aria-labelledby="again"] .btn--primary').click();
          await page.locator('[data-answer="done"]').waitFor();
          await page.locator('.draft details.rests summary').first().click();
          await page.locator('.draft .toggle').first().click();
          await shot('09-drafts');
          for (const [name, m] of [['10-one-held-back', 'wrong-basis'], ['11-none', 'all-rejected'], ['12-rate-limited', 'rate_limited']]) {
            mode(m);
            await write(MESSAGE[lang]);
            await press();
            await page.locator('[data-preview]').waitFor();
            await page.locator('[data-agree]').click();
            await page.locator('[data-answer="done"], [data-answer="failed"]').waitFor();
            if (await page.locator('[data-withheld] summary').count()) await page.locator('[data-withheld] summary').click();
            await shot(name);
          }
          mode('model-stop');
          await write(MESSAGE[lang]);
          await press();
          await page.locator('[data-preview]').waitFor();
          await page.locator('[data-agree]').click();
          await page.locator('[data-stop]').waitFor();
          await shot('13-stop-model');
          mode('ok');
          await write(REFUSAL[lang]);
          await press();
          await page.locator('[data-stop], [data-preview]').first().waitFor();
          await shot('14-stop-device');
          await page.goto(app.url + '#/reply/picture');
          await page.locator('[data-picture="pick"]').waitFor();
          await shot('15-picture-pick');
          // A made-up screenshot, drawn here.
          const png = await page.evaluate(() => {
            const canvas = document.createElement('canvas');
            [canvas.width, canvas.height] = [780, 1688];
            const c = canvas.getContext('2d');
            c.fillStyle = '#e9e4da';
            c.fillRect(0, 0, 780, 1688);
            c.fillStyle = '#c9c3b5';
            c.fillRect(0, 0, 780, 170);
            c.fillStyle = '#8a5a3c';
            c.beginPath();
            c.arc(90, 95, 45, 0, 7);
            c.fill();
            const bubble = (x, y, w, colour, text) => {
              c.fillStyle = colour;
              c.beginPath();
              c.roundRect(x, y, w, 84, 24);
              c.fill();
              c.fillStyle = '#151412';
              c.font = '32px sans-serif';
              c.fillText(text, x + 28, y + 54);
            };
            bubble(330, 300, 420, '#cfd6f6', 'coffee on thursday?');
            bubble(30, 430, 380, '#ffffff', 'cant thursday, work');
            bubble(30, 530, 300, '#ffffff', 'friday maybe?');
            return canvas.toDataURL('image/png').split(',')[1];
          });
          await page.locator('input[type="file"]').setInputFiles({ name: 's.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
          await page.locator('.shot[data-ready="true"]').waitFor();
          const slider = page.locator('input[type="range"]').first();
          await slider.focus();
          for (let i = 0; i < 11; i++) await page.keyboard.press('ArrowRight');
          await page.locator('.shot[data-ready="true"]').waitFor();
          await shot('16-picture');
          await page.locator('[data-agree]').click();
          await page.locator('[data-picture="check"]').waitFor();
          await shot('17-picture-check');
          mode('down');
          await page.goto(app.url + '#/reply');
          await page.reload();
          await page.locator('[data-reply="down"]').waitFor();
          await page.locator('textarea').fill(MESSAGE[lang]);
          await shot('18-write-down');
          await press();
          await page.locator('[data-answer="local"], [data-stop]').first().waitFor();
          await shot('19-local');
          await page.goto(app.url + '#/settings');
          await page.locator('#settings-reply').waitFor();
          await shot('20-settings');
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
console.log(`screenshots in ${out}`);
