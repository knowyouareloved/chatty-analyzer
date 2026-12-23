// Browser smoke test of the import flow, on the BUILT app, served under a sub-path.
//
//   npm run build -w app && node app/tests/smoke.mjs
//
// In Chromium, Firefox and WebKit, at 390x844 and 1280x800, it walks:
//   first run -> sample chat -> "which one is you" -> overview
// and checks that
//   - the numbers on the overview are the ones the core computes for the same chat,
//   - a reload keeps the chat,
//   - delete everything leaves storage empty, and a second open tab starts over too,
//   - the app opens offline once its shell is cached (Chromium and Firefox),
//   - there are no console errors and no request to any other origin, and the page's content
//     security policy refuses one when it is tried,
//   - everything also works when the engine worker cannot start (in-process fallback),
//   - with no backend configured, the written report says so and nothing is ever sent.
// Then it builds the app once more WITH a backend configured (backend/dev-server.mjs, started
// here on a free port) and runs the consent and narrative flow against it: see narrative.mjs
// for what that proves, and the reply helper: see replies.mjs. RUMU_SMOKE_NARRATIVE=0 skips that
// second half; RUMU_SMOKE_ONLY=replies (or narrative, gate, traces, widths, import, access) runs only that part.
// What the browser keeps by itself (history, restored tabs, typed words): see traces.mjs.
// Files with several chats, and a newer export of a stored chat: see import.mjs.
//
// Playwright is not a dependency of the app. It is looked up at $PLAYWRIGHT_PATH, then
// /opt/npm-tools/node_modules/playwright, then as an installed package. If it cannot be found
// the test fails with a clear message, unless RUMU_SMOKE_OPTIONAL=1 makes that a skip.
//
//   RUMU_SMOKE_ENGINES=chromium,webkit   run only some engines
//   RUMU_SMOKE_OPTIONAL=1                exit 0 when Playwright or a browser is missing

import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Failure as ShellFailure, runShell } from './shell.mjs';
import { Failure as AccessFailure, runAccess, runKeyboard } from './access.mjs';
import { Failure as GateFailure, runGate } from './gate.mjs';
import { Failure as ImportFailure, runImport } from './import.mjs';
import { Failure as NarrativeFailure, runNarrative } from './narrative.mjs';
import { Failure as RepliesFailure, MESSAGE, runReplies } from './replies.mjs';
import { Failure as WidthsFailure, runWidths } from './widths.mjs';
import { loadPlaywright } from './playwright.mjs';
import { serve } from './serve.mjs';
import { Failure as TracesFailure, runTraces } from './traces.mjs';

const OPTIONAL = process.env.RUMU_SMOKE_OPTIONAL === '1';
const ENGINES = (process.env.RUMU_SMOKE_ENGINES ?? 'chromium,firefox,webkit').split(',').filter(Boolean);
const VIEWPORTS = [
  { name: '390x844', width: 390, height: 844 },
  { name: '1280x800', width: 1280, height: 800 },
];
const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const DIST = here('../dist');
/** The second build, with a backend configured. Under node_modules so git never sees it. */
const DIST_NARRATOR = here('../node_modules/.rumu-smoke-narrator');
const ONLY = process.env.RUMU_SMOKE_ONLY ?? '';
const NARRATIVE = process.env.RUMU_SMOKE_NARRATIVE !== '0';
const SAMPLE = here('../../reference/examples/sample_chat.txt');
const ME = 'Leo Brandt';
/** Another origin (nothing listens there). The app must not be able to reach it. */
const BLOCKED_PROBE = 'http://127.0.0.1:9/';

function skipOrFail(message) {
  if (OPTIONAL) {
    console.log(`SKIPPED: ${message} (RUMU_SMOKE_OPTIONAL=1)`);
    process.exit(0);
  }
  console.error(`FAILED: ${message}`);
  console.error('Set RUMU_SMOKE_OPTIONAL=1 to skip the browser smoke test where Playwright is not installed.');
  process.exit(1);
}

if (!existsSync(`${DIST}/index.html`)) {
  console.error('FAILED: app/dist is missing. Run `npm run build -w app` first.');
  process.exit(1);
}

const playwright = await loadPlaywright();
if (!playwright) skipOrFail('Playwright was not found (looked at $PLAYWRIGHT_PATH, /opt/npm-tools/node_modules/playwright and node_modules)');
if (!process.env.PLAYWRIGHT_BROWSERS_PATH && existsSync('/opt/pw-browsers')) {
  process.env.PLAYWRIGHT_BROWSERS_PATH = '/opt/pw-browsers';
}

// ---------------------------------------------------------------- what the core says
// The real core, loaded from its TypeScript source through Vite, computes the expected
// numbers in Node from the same file the app ships as its sample.
async function expectedFromCore() {
  const { createServer } = await import('vite');
  const vite = await createServer({
    configFile: false,
    root: here('..'),
    logLevel: 'error',
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
  });
  try {
    const core = await vite.ssrLoadModule(here('../../core/src/index.ts'));
    const { messages } = core.parseChat(readFileSync(SAMPLE, 'utf8'));
    const stats = core.computeStats(messages, { me: ME });
    const flags = core.findSafetyFlags(messages);
    const sum = (o) => Object.values(o ?? {}).reduce((a, b) => a + b, 0);
    const ledger = Object.values(stats.lexicon)
      .map((n) => [n.B ?? 0, n.A ?? 0])
      .sort((x, y) => y[0] + y[1] - (x[0] + x[1]))[0];
    return {
      // Exactly what the app must send for this chat when the user agrees with the defaults.
      requestJson: JSON.stringify(core.buildNarrativeRequest(messages, stats, { me: ME, lang: 'en', sendNames: false })),
      // The same for a reply to MESSAGE, with everything left switched on.
      replyJson: JSON.stringify(core.prepareReply({ messages, me: ME }, { incoming: MESSAGE, vibe: 'usual', lang: 'en', now: Date.now() - new Date().getTimezoneOffset() * 60_000 }).request),
      textSplit: `${stats.totals.text.B ?? 0}/${stats.totals.text.A ?? 0}`,
      startsSplit: `${stats.totals.initiations.B ?? 0}/${stats.totals.initiations.A ?? 0}`,
      ledgerTop: `${ledger[0]}/${ledger[1]}`,
      them: stats.people.A,
      flags: flags.map((f) => f.flag),
      raw: {
        messages: String(stats.totals.messages),
        days: String(stats.totals.days_active),
        streak: String(stats.totals.longest_streak_days),
        'reply-you': String(stats.reply_median_min.B),
        'reply-them': String(stats.reply_median_min.A),
        starts: `${stats.totals.initiations.B ?? 0}/${stats.totals.initiations.A ?? 0}`,
        silence: String(stats.totals.longest_silence_days),
        record: `${stats.totals.record_day[0]}:${stats.totals.record_day[1]}`,
        late: String(stats.totals.late_night_share),
      },
      share: Math.round((sum(stats.kinds.B) / (sum(stats.kinds.A) + sum(stats.kinds.B))) * 100),
      // What an English reader sees for the headline number.
      messagesText: new Intl.NumberFormat('en-US').format(stats.totals.messages),
    };
  } finally {
    await vite.close();
  }
}

// ---------------------------------------------------------------- helpers
class Failure extends Error {}
function check(condition, message) {
  if (!condition) throw new Failure(message);
}
function same(actual, expected, what) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  check(a === e, `${what}: expected ${e}, got ${a}`);
}

/** Everything RUMU has stored in this browser profile, by kind. */
function storageReport() {
  return (async () => {
    const report = { local: localStorage.length, session: sessionStorage.length, cookies: document.cookie.length, records: 0, databases: [] };
    const names = indexedDB.databases ? (await indexedDB.databases()).map((d) => d.name) : ['rumu'];
    report.databases = names;
    for (const name of names) {
      await new Promise((resolve, reject) => {
        const open = indexedDB.open(name);
        // If the database did not exist, opening creates an empty one: undo that.
        let created = false;
        open.onupgradeneeded = () => (created = true);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const stores = Array.from(db.objectStoreNames);
          const finish = () => {
            db.close();
            if (created) indexedDB.deleteDatabase(name);
            resolve();
          };
          if (stores.length === 0) return finish();
          const tx = db.transaction(stores, 'readonly');
          for (const store of stores) {
            const count = tx.objectStore(store).count();
            count.onsuccess = () => (report.records += count.result);
          }
          tx.oncomplete = finish;
          tx.onerror = () => reject(tx.error);
        };
      });
    }
    return report;
  })();
}

async function readOverview(page) {
  await page.locator('.stats [data-stat="messages"]').waitFor({ timeout: 90_000 });
  return page.evaluate(() => ({
    heading: document.querySelector('h1')?.textContent,
    raw: Object.fromEntries(Array.from(document.querySelectorAll('.stat')).map((el) => [el.dataset.stat, el.dataset.raw])),
    messagesText: document.querySelector('[data-stat="messages"] .stat__value')?.textContent,
    share: document.querySelector('.stat__split')?.style.getPropertyValue('--a'),
    flags: Array.from(document.querySelectorAll('.card--warn [data-flag]')).map((el) => el.dataset.flag),
    safetyBeforeNumbers: (() => {
      const card = document.querySelector('.card--warn');
      const stats = document.querySelector('.stats');
      return !card || Boolean(card.compareDocumentPosition(stats) & Node.DOCUMENT_POSITION_FOLLOWING);
    })(),
    charts: document.querySelectorAll('svg.chart path').length,
    engine: document.documentElement.dataset.engine,
  }));
}

// ---------------------------------------------------------------- one run
async function run(browser, server, expected, viewport, { blockWorker, engineName }) {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    locale: 'en-GB',
    serviceWorkers: 'allow',
  });
  const errors = [];
  const foreign = [];
  const writes = [];
  context.on('request', (request) => {
    const url = request.url();
    if (url.startsWith('data:') || url.startsWith('blob:')) return;
    if (url.startsWith(BLOCKED_PROBE)) return; // sent on purpose below, to see it refused
    if (!url.startsWith(server.origin + '/')) foreign.push(url);
    if (request.method() !== 'GET') writes.push(`${request.method()} ${url}`);
  });
  if (blockWorker) {
    // The engine worker's script cannot be fetched: the app must fall back to the page. (Asked
    // for under a name that does not exist, because the service worker has the real one.)
    await context.addInitScript(() => {
      const Real = window.Worker;
      window.Worker = function (url, options) {
        return new Real(String(url).replace(/\.js$/, '.missing.js'), options);
      };
    });
  }
  const page = await context.newPage();
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    // The one error we cause on purpose: the browser reporting the blocked worker script.
    if (blockWorker && /worker|Failed to load resource|ERR_FAILED/i.test(message.text() + message.location().url)) return;
    errors.push(message.text());
  });
  page.on('pageerror', (error) => {
    if (blockWorker && /worker/i.test(String(error))) return;
    errors.push(`uncaught: ${error.message}`);
  });

  try {
    // First run: the age gate holds until the box is ticked.
    await page.goto(server.url);
    await page.locator('h1').waitFor();
    same(await page.locator('h1').textContent(), 'See what your chat actually says.', 'first-run heading');
    await page.locator('button[type="submit"]').click();
    await page.locator('[role="alert"]').waitFor();
    check(!page.url().includes('#/import'), 'the age gate let an unticked box through');
    await page.locator('input[type="checkbox"]').check();
    await page.locator('button[type="submit"]').click();

    // Where to start: no backend in this build, so "answer one message" cannot be pressed.
    await page.locator('[data-door="chat"]').waitFor();
    same(await page.locator('[data-door]').evaluateAll((all) => all.map((d) => `${d.dataset.door}:${d.tagName}`)), ['chat:A', 'sample:BUTTON', 'reply:DIV'], 'the doors of the start screen');
    await page.locator('[data-door="chat"]').click();

    // Import: a file, picked as a person would (the same chat the app ships as its sample).
    await page.locator('input[type="file"]').setInputFiles(SAMPLE);

    // Which one is you: nothing preselected; pick Leo.
    await page.locator('.choice').first().waitFor({ timeout: 90_000 });
    same(await page.locator('.choice input:checked').count(), 0, 'preselected participants');
    await page.locator('.choice', { hasText: ME }).click();
    await page.locator('button[type="submit"]').click();

    // Overview: the numbers are the core's.
    const shown = await readOverview(page);
    same(shown.heading, `You and ${expected.them}`, 'overview heading');
    same(shown.raw, expected.raw, 'headline numbers vs the core');
    same(shown.messagesText, expected.messagesText, 'formatted message count');
    same(shown.share, String(expected.share), 'share of voice');
    same(shown.flags, expected.flags, 'safety flags vs the core');
    check(shown.safetyBeforeNumbers, 'the safety card is not above the numbers');
    check(shown.charts > 30, `charts drew only ${shown.charts} bars`);
    same(shown.engine, blockWorker ? 'in-process' : 'worker', 'where the engine ran');
    // The "works offline" notice waits for a screen with room, and lies on no heading and on
    // nothing one could press in the navigation.
    if (!blockWorker) {
      const notice = page.locator('.update');
      if (await notice.waitFor({ timeout: 8_000 }).then(() => true, () => false)) {
        const clash = await page.evaluate(() => {
          const box = document.querySelector('.update')?.getBoundingClientRect();
          if (!box) return null;
          const hit = (el) => { const r = el.getBoundingClientRect(); return r.left < box.right && r.right > box.left && r.top < box.bottom && r.bottom > box.top; };
          return [...document.querySelectorAll('h1, .nav__item')].filter(hit).map((el) => el.textContent);
        });
        same(clash ?? [], [], 'what the offline notice lies on');
      }
    }
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(overflow <= 0, `the overview scrolls sideways by ${overflow}px`);

    // No backend is configured in this build: the written report says so, offers nothing to
    // press, and (checked at the end of this run) not one request goes anywhere else.
    await page.locator('[data-part="narrative"]').click();
    await page.locator('[data-narrative="unset"]').waitFor();
    same(await page.locator('[data-narrative] .btn').count(), 0, 'buttons on the written report with no backend configured');
    check((await page.locator('main .banner').textContent()).includes('no writing service connected'), 'the reason the written report is unavailable is not given');
    await page.goto(server.url + '#/chat/x/narrative/send');
    await page.locator('h1').waitFor();
    same(await page.locator('[data-agree]').count(), 0, 'an "agree and send" button with no backend configured');
    await page.goto(server.url);
    await readOverview(page);

    // Reload keeps the chat, with the same numbers.
    await page.reload();
    const again = await readOverview(page);
    same(again.raw, expected.raw, 'headline numbers after reload');
    same(again.heading, shown.heading, 'overview heading after reload');
    // The wrong "you" can be put right, and back: the numbers follow.
    for (const [you, them] of [[expected.them, ME], [ME, expected.them]]) {
      await page.locator('[data-me] a').click();
      await page.locator('.choice', { hasText: you }).click();
      await page.locator('button[type="submit"]').click();
      await page.locator('h1', { hasText: `You and ${them}` }).waitFor({ timeout: 60_000 });
    }
    same((await readOverview(page)).raw, expected.raw, 'headline numbers after "you" was changed and changed back');
    const stored = await page.evaluate(storageReport);
    check(stored.records > 0, 'nothing was stored on the device');
    same([stored.local, stored.session, stored.cookies], [0, 0, 0], 'localStorage, sessionStorage, cookies');

    // Offline: once the shell is cached, the app opens and shows the chat with no network.
    // (Playwright's WebKit build fails inside `reload()` while offline with a service worker,
    // "WebKit encountered an internal error", so this step runs in Chromium and Firefox.)
    if (engineName !== 'webkit' && !blockWorker) {
      await page.evaluate(() => navigator.serviceWorker.ready.then(() => new Promise((r) => setTimeout(r, 500))));
      await context.setOffline(true);
      await page.reload();
      const offline = await readOverview(page);
      same(offline.raw, expected.raw, 'headline numbers while offline');
      await context.setOffline(false);
    }

    // The page's own policy refuses a request to any other origin, and inline script.
    const probe = await context.newPage();
    await probe.goto(server.url);
    const refused = await probe.evaluate(
      (url) =>
        new Promise((resolve) => {
          document.addEventListener('securitypolicyviolation', (event) => resolve(event.effectiveDirective));
          fetch(url).then(() => resolve('sent'), () => undefined);
          setTimeout(() => resolve('no policy'), 3000);
        }),
      BLOCKED_PROBE + 'collect',
    );
    same(refused, 'connect-src', 'what the content security policy said to a request to another origin');
    await probe.close();

    // The legal pages are pages of their own, also from the cache.
    await page.goto(server.url + '#/settings');
    await page.locator('[data-legal="privacy"]').click();
    await page.locator('h1', { hasText: 'Privacy policy' }).waitFor();
    await page.locator('header a').first().click();
    await readOverview(page);

    // A copy of everything: saved as a file, everything deleted, and brought back from it.
    await page.goto(server.url + '#/settings');
    await page.locator('[data-copy]').click();
    const [saved] = await Promise.all([page.waitForEvent('download'), page.locator('dialog[open] button').nth(1).click()]);
    const copy = { name: saved.suggestedFilename(), mimeType: 'application/json', buffer: readFileSync(await saved.path()) };
    check(/^rumu-copy-\d{4}-\d\d-\d\d\.json$/.test(copy.name), `the copy is called ${copy.name}`);
    await page.locator('button.row--danger').click();
    await page.locator('dialog[open] .btn--danger').click();
    await page.locator('main .banner--good').waitFor();
    await page.locator('input[type="checkbox"]').check();
    await page.locator('button[type="submit"]').click();
    await page.locator('[data-door="chat"]').click();
    await page.locator('input[type="file"]').setInputFiles(copy);
    await page.locator('[data-restored="1/0"]').waitFor({ timeout: 90_000 });
    await page.locator('main .btn--primary').click();
    same((await readOverview(page)).raw, expected.raw, 'headline numbers after bringing a copy back');

    // A second tab is open on the chats list while the first one deletes everything.
    const otherTab = await context.newPage();
    await otherTab.goto(server.url + '#/chats');
    await otherTab.locator('.chat-item').waitFor();

    // Delete everything empties storage and starts over.
    await page.goto(server.url + '#/settings');
    await page.locator('button.row--danger').click();
    await page.locator('dialog[open] .btn--danger').click();
    await page.locator('main .banner--good').waitFor();
    same(await page.locator('h1').textContent(), 'See what your chat actually says.', 'screen after delete everything');
    const after = await page.evaluate(storageReport);
    same(after.records, 0, 'records left after delete everything');
    // The other tab must not go on showing what was deleted: it starts over as well.
    await otherTab.locator('h1', { hasText: 'See what your chat actually says.' }).waitFor({ timeout: 15_000 }).catch(() => {
      throw new Failure('a second tab still showed the chats after delete everything in the first');
    });
    same(await otherTab.locator('.chat-item').count(), 0, 'chats listed in the second tab after delete everything');
    await otherTab.close();
    await page.reload();
    await page.locator('h1').waitFor();
    same(await page.locator('h1').textContent(), 'See what your chat actually says.', 'screen after delete + reload');
    same((await page.evaluate(storageReport)).records, 0, 'records left after delete + reload');

    same(errors, [], 'console errors');
    same(foreign, [], 'requests to another origin');
    same(writes, [], 'requests that send data');
  } finally {
    await context.close();
  }
}

// ---------------------------------------------------------------- main
const expected = await expectedFromCore();
const server = await serve(DIST, '/rumu/');
let failed = 0;
let ran = 0;
try {
  for (const name of ENGINES) {
    let browser;
    try {
      browser = await playwright[name].launch();
    } catch (error) {
      const message = `${name} could not be started: ${String(error).split('\n')[0]}`;
      if (OPTIONAL) {
        console.log(`SKIPPED  ${message}`);
        continue;
      }
      console.error(`FAILED   ${message}`);
      failed++;
      continue;
    }
    if (!ONLY || ONLY === 'gate') {
      ran++;
      const started = Date.now();
      try {
        await runGate(browser, server);
        console.log(`ok       ${name.padEnd(8)} 390x844  age gate after 17+  ${Date.now() - started} ms`);
      } catch (error) {
        failed++;
        console.error(`FAILED   ${name.padEnd(8)} 390x844  age gate after 17+\n         ${error instanceof GateFailure ? error.message : (error?.stack ?? error)}`);
      }
    }
    if (!ONLY || ONLY === 'traces') {
      ran++;
      const started = Date.now();
      try {
        await runTraces(playwright[name], name, server);
        console.log(`ok       ${name.padEnd(8)} 390x844  what the browser itself keeps  ${Date.now() - started} ms`);
      } catch (error) {
        failed++;
        console.error(`FAILED   ${name.padEnd(8)} 390x844  what the browser itself keeps\n         ${error instanceof TracesFailure ? error.message : (error?.stack ?? error)}`);
      }
    }
    if (!ONLY || ONLY === 'import') {
      ran++;
      const started = Date.now();
      try {
        await runImport(browser, { server, expected, viewport: { width: 390, height: 844 }, readOverview });
        console.log(`ok       ${name.padEnd(8)} 390x844  bringing chats in  ${Date.now() - started} ms`);
      } catch (error) {
        failed++;
        console.error(`FAILED   ${name.padEnd(8)} 390x844  bringing chats in\n         ${error instanceof ImportFailure ? error.message : (error?.stack ?? error)}`);
      }
    }
    if (!ONLY || ONLY === 'widths') {
      ran++;
      const started = Date.now();
      try {
        const { looks } = await runWidths(browser, { server, sample: SAMPLE, me: ME });
        console.log(`ok       ${name.padEnd(8)} 1280 to 320 px and back  ${Date.now() - started} ms  (${looks} looks)`);
      } catch (error) {
        failed++;
        console.error(`FAILED   ${name.padEnd(8)} 1280 to 320 px and back\n         ${error instanceof WidthsFailure ? error.message : (error?.stack ?? error)}`);
      }
    }
    for (const viewport of ONLY ? [] : VIEWPORTS) {
      for (const blockWorker of [false, true]) {
        const label = `${name.padEnd(8)} ${viewport.name.padEnd(8)} ${blockWorker ? 'worker blocked' : 'worker'}`;
        const started = Date.now();
        ran++;
        try {
          await run(browser, server, expected, viewport, { blockWorker, engineName: name });
          console.log(`ok       ${label}  ${Date.now() - started} ms`);
        } catch (error) {
          failed++;
          console.error(`FAILED   ${label}\n         ${error instanceof Failure ? error.message : (error?.stack ?? error)}`);
        }
      }
    }
    await browser.close();
  }
} finally {
  await server.close();
}

// ---------------------------------------------------------------- with a narrator backend
if (NARRATIVE && ONLY !== 'gate' && ONLY !== 'traces' && ONLY !== 'widths' && ONLY !== 'import' && failed === 0 && (ran > 0 || ONLY)) {
  const { rmSync } = await import('node:fs');
  // The static server first (its origin is what the backend allows), then the backend (its
  // origin is what the app is built to talk to), then the build.
  const app = await serve(DIST_NARRATOR, '/rumu/');
  const { startDevServer } = await import(here('../../backend/dev-server.mjs'));
  const dev = await startDevServer({ port: 0, mode: 'ok', allowOrigin: app.origin });
  try {
    const { build } = await import('vite');
    process.env.VITE_RUMU_API = dev.origin;
    // The Vite dev server that loaded the core above left NODE_ENV at "development"; this has
    // to be the same production build that is deployed.
    process.env.NODE_ENV = 'production';
    await build({ root: here('..'), mode: 'production', logLevel: 'error', build: { outDir: DIST_NARRATOR, emptyOutDir: true } });
    delete process.env.VITE_RUMU_API;
    const narrated = { requestJson: expected.requestJson, share: expected.textSplit, starts: expected.startsSplit, ledgerTop: expected.ledgerTop, them: expected.them };
    for (const name of ENGINES) {
      let browser;
      try {
        browser = await playwright[name].launch();
      } catch {
        continue; // already reported above
      }
      const size = (viewport) => ({ width: viewport.width, height: viewport.height });
      const parts = {
        narrative: ['consent and narrative', (viewport) => runNarrative(browser, { app, dev, expected: narrated, viewport: size(viewport) })],
        replies: ['replies', (viewport) => runReplies(browser, { app, dev, expected, viewport: size(viewport), engineName: name })],
        shell: ['inside the iPhone shell', (viewport) => runShell(browser, { app, dev, viewport: size(viewport), shots: process.env.RUMU_SHELL_SHOTS })],
      };
      // (Playwright's WebKit follows the Mac setting under which Tab skips links.)
      if (name !== 'webkit' && (!ONLY || ONLY === 'access')) {
        ran++;
        try {
          const { stops } = await runKeyboard(browser, { app, dev });
          console.log(`ok       ${name.padEnd(8)} keyboard alone, first screen to a copied draft  (${stops} stops, all visible)`);
        } catch (error) {
          failed++;
          console.error(`FAILED   ${name.padEnd(8)} keyboard alone\n         ${error instanceof AccessFailure ? error.message : (error?.stack ?? error)}`);
        }
      }
      if (name === 'chromium' && (!ONLY || ONLY === 'access')) {
        // Spanish has the longest words and Japanese breaks its lines anywhere.
        for (const look of (process.env.RUMU_SMOKE_LOOKS ?? 'en-light,es-dark,ja-light').split(',')) {
          const [lang, scheme] = look.split('-');
          const label = `${name.padEnd(8)} accessibility, ${lang}, ${scheme}`;
          const started = Date.now();
          ran++;
          try {
            const { states } = await runAccess(browser, { app, dev, lang, scheme });
            console.log(`ok       ${label}  ${Date.now() - started} ms  (${states} states)`);
          } catch (error) {
            failed++;
            console.error(`FAILED   ${label}\n         ${error instanceof AccessFailure ? error.message : (error?.stack ?? error)}`);
          }
        }
      }
      // A computer without any of our fonts shows a wider one (GitHub's own machines do), and
      // in it a number once broke away from its "%".
      if (name === 'chromium' && (!ONLY || ONLY === 'access')) {
        for (const lang of (process.env.RUMU_SMOKE_WIDE ?? 'es,en,ja').split(',')) {
          const label = `${name.padEnd(8)} a wide font, ${lang}`;
          const started = Date.now();
          ran++;
          try {
            const { states } = await runAccess(browser, { app, dev, lang, wide: true });
            console.log(`ok       ${label}  ${Date.now() - started} ms  (${states} states)`);
          } catch (error) {
            failed++;
            console.error(`FAILED   ${label}\n         ${error instanceof AccessFailure ? error.message : (error?.stack ?? error)}`);
          }
        }
      }
      for (const viewport of VIEWPORTS) {
        for (const [part, [what, start]] of Object.entries(parts)) {
          if (ONLY && ONLY !== part) continue;
          // An iPhone, and an iPad would be the same page: its web view is WebKit.
          if (part === 'shell' && (name === 'firefox' || viewport.width > 600)) continue;
          const label = `${name.padEnd(8)} ${viewport.name.padEnd(8)} ${what}`;
          const started = Date.now();
          ran++;
          dev.setMode('ok');
          try {
            const counts = await start(viewport);
            console.log(`ok       ${label}  ${Date.now() - started} ms  (${counts.posts} POSTs, one per press; ${counts.health} health checks)`);
          } catch (error) {
            failed++;
            console.error(`FAILED   ${label}\n         ${error instanceof NarrativeFailure || error instanceof ShellFailure || error instanceof RepliesFailure ? error.message : (error?.stack ?? error)}`);
          }
        }
      }
      await browser.close();
    }
  } finally {
    await dev.close();
    await app.close();
    rmSync(DIST_NARRATOR, { recursive: true, force: true });
  }
}
console.log(`${ran - failed}/${ran} runs passed; expected numbers from the core: ${JSON.stringify(expected.raw)}`);
process.exit(failed > 0 || ran === 0 ? (OPTIONAL && ran === 0 ? 0 : 1) : 0);
