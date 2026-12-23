// Screenshots of every screen, for looking at the app the way a person would:
//   node tests/shots.mjs [outDir] [--engines=chromium,firefox,webkit] [--langs=en,es,ja]
// Builds nothing: run `npm run build -w app` first. Not part of CI.

import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadPlaywright } from './playwright.mjs';
import { serve } from './serve.mjs';

const args = process.argv.slice(2);
const flag = (name, fallback) => (args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? fallback).split(',');
const out = args.find((a) => !a.startsWith('--')) ?? '/tmp/rumu-app/shots';
const engines = flag('engines', 'chromium,firefox,webkit');
const langs = flag('langs', 'en');
const VIEWPORTS = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'desktop', width: 1280, height: 800 },
];
const SCHEMES = flag('schemes', 'light,dark');

const playwright = await loadPlaywright();
if (!playwright) {
  console.error('Playwright is not available; cannot take screenshots.');
  process.exit(1);
}

const dist = fileURLToPath(new URL('../dist', import.meta.url));
const server = await serve(dist);
mkdirSync(out, { recursive: true });

const FLAGGED_CHAT = [
  '[10/01/2025, 21:02:11] Maya Ortiz: where were you last night',
  '[10/01/2025, 21:03:00] Leo Brandt: out with friends, i was so drunk honestly',
  '[10/01/2025, 21:04:00] Maya Ortiz: who were you with',
  '[14/01/2025, 09:00:00] Leo Brandt: sorry. can you send me 200 for rent',
  '[15/01/2025, 23:30:00] Maya Ortiz: some days i want to die',
  '[16/01/2025, 08:10:00] Leo Brandt: i am here. call me',
].join('\n');

try {
  for (const engine of engines) {
    const browser = await playwright[engine].launch();
    for (const lang of langs) {
      for (const viewport of VIEWPORTS) {
        for (const scheme of SCHEMES) {
          const context = await browser.newContext({
            viewport: { width: viewport.width, height: viewport.height },
            colorScheme: scheme,
            locale: { en: 'en-GB', es: 'es-ES', ja: 'ja-JP' }[lang],
            deviceScaleFactor: 1,
          });
          const page = await context.newPage();
          const shot = async (name, fullPage = true) => {
            await page.waitForTimeout(150);
            await page.screenshot({ path: `${out}/${engine}-${lang}-${viewport.name}-${scheme}-${name}.png`, fullPage });
          };
          await page.goto(server.url);
          await page.locator('h1').waitFor();
          await shot('01-first-run');
          await page.locator('button[type="submit"]').click();
          await shot('02-first-run-error');
          await page.locator('input[type="checkbox"]').check();
          await page.locator('button[type="submit"]').click();
          await page.locator('[data-door="chat"]').waitFor();
          await shot('03-start');
          await page.locator('[data-door="chat"]').click();
          await page.locator('.picker').waitFor();
          await shot('03-import');
          for (const app of ['whatsapp', 'line', 'telegram', 'instagram']) {
            await page.goto(`${server.url}#/guide/${app}`);
            await page.locator(`[data-app="${app}"]`).waitFor();
            await shot(`04-guide-${app}`);
          }
          await page.goto(server.url + '#/import');
          await page.locator('.picker').waitFor();
          // A wrong file.
          await page.locator('input[type="file"]').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('Dear diary') });
          await page.locator('.banner--bad').waitFor();
          await shot('05-import-error');
          // Paste a chat with flagged moments.
          await page.locator('.picker ~ button.btn').first().click();
          await page.locator('textarea').fill(FLAGGED_CHAT);
          await shot('06-import-paste');
          await page.locator('button.btn--primary').click();
          await page.locator('.choice').first().waitFor();
          await shot('07-which-one');
          await page.locator('button[type="submit"]').click();
          await shot('08-which-one-error');
          await page.locator('.choice').nth(1).click();
          await page.locator('button[type="submit"]').click();
          await page.locator('.card--warn').waitFor();
          await shot('09-overview-flagged');
          // The sample chat.
          await page.goto(server.url + '#/start');
          await page.locator('[data-door="sample"]').click();
          await page.locator('.stats').waitFor({ timeout: 60000 });
          await shot('10-overview-sample');
          await shot('10b-overview-sample-fold', false);
          await page.locator('details.chart-table summary').first().click();
          await shot('10c-overview-table');
          // The four screens of the full report, then the written report (this build has no
          // backend, so it shows why it is unavailable; see app/tests/narrative.mjs for the rest).
          for (const part of ['balance', 'rhythm', 'warmth', 'words']) {
            await page.goto(server.url + '#/');
            await page.locator(`[data-part="${part}"]`).click();
            await page.locator('.report').waitFor();
            await shot(`11-report-${part}`);
          }
          await page.locator('.pager__next').click();
          await page.locator('[data-narrative]').waitFor();
          await shot('11-written-unavailable');
          await page.goto(server.url + '#/chats');
          await page.locator('ul.list').waitFor();
          await shot('12-chats');
          await page.locator('.chat-item__delete').first().click();
          await shot('13-chats-delete', false);
          await page.keyboard.press('Escape');
          await page.goto(server.url + '#/settings');
          await page.locator('fieldset.seg').waitFor();
          await shot('14-settings');
          await page.locator('button.row--danger').click();
          await shot('15-settings-delete', false);
          await page.locator('dialog[open] .btn--danger').click();
          await page.locator('main .banner--good').waitFor();
          await shot('16-after-delete');
          await context.close();
        }
      }
    }
    await browser.close();
    console.log(`${engine}: done`);
  }
} finally {
  await server.close();
}
console.log(`screenshots in ${out}`);
