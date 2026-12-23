// How RUMU holds up with the chat of ten years: 100,000 and 500,000 messages, nearly all of
// them different, in real browsers. Not part of smoke.mjs: it takes minutes, and its numbers
// belong to the machine it runs on.
//
//   npm run build && node app/tests/large.mjs [--counts=100000,500000] [--engines=chromium,firefox,webkit] [--trace=yes]
//
// For every step a person takes: how long until the next screen is there, the longest time the
// page could not draw (the gap between two frames), and how much more memory all processes of
// the browser held at the peak than before the app was opened. The chat is made up.
//
// A frame can also be late because the machine is busy with something else. --trace=yes asks
// Chromium for the longest single task of the page in time it really used the processor, which
// is the page's own doing and nobody else's. (Tracing makes the other numbers worse.)

import { readdirSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { loadPlaywright } from './playwright.mjs';
import { serve } from './serve.mjs';

const flag = (name, fallback) => (process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? fallback).split(',');
const playwright = await loadPlaywright();
const vite = await createServer({ root: fileURLToPath(new URL('../../core', import.meta.url)), configFile: false, server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
const { bigWhatsAppChat } = await vite.ssrLoadModule('/bench/chat.ts');
await vite.close();
const DIST = fileURLToPath(new URL('../dist', import.meta.url));

/** Memory of a process and all it started, in MB, shared pages counted once (Linux only). */
function memoryOf(root) {
  const parents = new Map();
  for (const pid of readdirSync('/proc').filter((x) => /^\d+$/.test(x))) {
    try {
      parents.set(Number(pid), Number(readFileSync(`/proc/${pid}/stat`, 'utf8').split(') ')[1].split(' ')[1]));
    } catch {
      // It ended while we were looking.
    }
  }
  const inside = (pid) => {
    for (let p = pid; p > 1; p = parents.get(p) ?? 0) if (p === root) return true;
    return false;
  };
  let kb = 0;
  for (const pid of parents.keys()) {
    if (!inside(pid)) continue;
    try {
      kb += Number(/^Pss:\s+(\d+)/m.exec(readFileSync(`/proc/${pid}/smaps_rollup`, 'utf8'))[1]);
    } catch {
      // The same.
    }
  }
  return kb / 1024;
}

const TRACE = flag('trace', 'no')[0] === 'yes';

/** The longest task on the page's own thread, in ms of processor time. */
function longestTask(trace) {
  const { traceEvents: events } = JSON.parse(trace.toString());
  const pages = new Set(events.filter((e) => e.name === 'thread_name' && e.args.name === 'CrRendererMain').map((e) => `${e.pid}/${e.tid}`));
  return events.filter((e) => e.ph === 'X' && /RunTask$/.test(e.name) && pages.has(`${e.pid}/${e.tid}`)).reduce((most, e) => Math.max(most, (e.tdur ?? 0) / 1000), 0);
}

async function measure(engine, count, server, dir) {
  const file = join(dir, `chat-${count}.txt`);
  const tracing = TRACE && engine === 'chromium';
  const host = await playwright[engine].launchServer();
  const browser = await playwright[engine].connect(host.wsEndpoint());
  const rows = [];
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-GB' });
    await context.addInitScript(() => {
      window.longest = 0;
      let last = performance.now();
      const tick = () => {
        const now = performance.now();
        window.longest = Math.max(window.longest, now - last);
        last = now;
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('about:blank');
    const before = memoryOf(host.process().pid);
    const step = async (name, act, there) => {
      await page.evaluate(() => (window.longest = 0));
      let peak = 0;
      const watch = setInterval(() => (peak = Math.max(peak, memoryOf(host.process().pid))), 250);
      if (tracing) await browser.startTracing(page, { categories: ['toplevel', 'devtools.timeline'] });
      const started = performance.now();
      await act();
      await page.locator(there).first().waitFor({ timeout: 600_000 });
      const ms = performance.now() - started;
      await page.waitForTimeout(300);
      clearInterval(watch);
      const cpu = tracing ? longestTask(await browser.stopTracing()) : undefined;
      peak = Math.max(peak, memoryOf(host.process().pid));
      rows.push({ name, ms, gap: await page.evaluate(() => window.longest), mb: peak - before, cpu });
      if (errors.length > 0) throw new Error(errors.join('; '));
    };
    await page.goto(server.url);
    await page.locator('input[name="age"]').check();
    await page.locator('button[type="submit"]').click();
    await page.locator('[data-door="chat"]').click();
    await page.locator('input[type="file"]').waitFor({ state: 'attached' });
    await step('import a file', () => page.locator('input[type="file"]').setInputFiles(file), '.choice');
    await page.locator('.choice', { hasText: 'Leo Brandt' }).click();
    await step('say who you are, count again', () => page.locator('button[type="submit"]').click(), '.stats');
    await step('open the app again', () => page.reload(), '.stats');
    await step('a page of the report', () => page.locator('[data-part="words"]').click(), 'h1');
    const reply = async (text) => {
      await page.goto(server.url + '#/reply');
      await page.locator('textarea').fill(text);
    };
    await reply('i keep thinking about the museum');
    await step('the first message to answer', () => page.locator('form button[type="submit"]').click(), '[data-answer], [data-stop]');
    await reply('how was the bakery');
    await step('the next one', () => page.locator('form button[type="submit"]').click(), '[data-answer], [data-stop]');
    await page.goto(server.url + '#/settings');
    await page.locator('[data-copy]').click();
    let copy = null;
    page.once('download', (d) => (copy = d));
    await step('save a copy', () => page.locator('dialog[open] button').nth(1).click(), 'main .banner--good');
    const saved = join(dir, 'copy.json');
    for (let i = 0; i < 100 && !copy; i++) await page.waitForTimeout(100);
    if (copy) await copy.saveAs(saved);
    await step('delete everything', async () => {
      await page.locator('button.row--danger').click();
      await page.locator('dialog[open] .btn--danger').click();
    }, 'input[name="age"]');
    if (copy) {
      await page.locator('input[name="age"]').check();
      await page.locator('button[type="submit"]').click();
      await page.locator('[data-door="chat"]').click();
      await page.locator('input[type="file"]').waitFor({ state: 'attached' });
      await step('bring the copy back', () => page.locator('input[type="file"]').setInputFiles(saved), '[data-restored], .banner--bad');
      if ((await page.locator('[data-restored]').count()) === 0) rows.at(-1).name += ' (REFUSED)';
    }
  } catch (error) {
    rows.push({ name: `STOPPED: ${String(error).split('\n')[0]}`, ms: NaN, gap: NaN, mb: NaN });
  } finally {
    await browser.close().catch(() => undefined);
    await host.close().catch(() => undefined);
  }
  return rows;
}

const server = await serve(DIST, '/rumu/');
const dir = mkdtempSync(join(tmpdir(), 'rumu-large-'));
try {
  for (const count of flag('counts', '100000,500000').map(Number)) {
    const text = bigWhatsAppChat(count, 7, true);
    writeFileSync(join(dir, `chat-${count}.txt`), text);
    for (const engine of flag('engines', 'chromium,firefox,webkit')) {
      console.log(`\n${count.toLocaleString('en')} messages, ${(Buffer.byteLength(text) / 1048576).toFixed(0)} MB, ${engine}`);
      for (const { name, ms, gap, mb, cpu } of await measure(engine, count, server, dir)) console.log(`  ${name.padEnd(32)}${(ms / 1000).toFixed(1).padStart(7)} s  frame gap ${gap.toFixed(0).padStart(5)} ms  +${mb.toFixed(0).padStart(5)} MB${cpu === undefined ? '' : `  longest task ${cpu.toFixed(0).padStart(4)} ms`}`);
    }
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
  await server.close();
}
