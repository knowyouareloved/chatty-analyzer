// The app inside the iPhone shell, with the phone's side played by this file. Run by smoke.mjs.
// The page is the real build; `window.Capacitor` is put there first, as Capacitor does, and
// every call to it is written down. It shows what the page does, not what iOS does: nobody has
// run this on a phone (docs/SHIPPING.md).
//
//   - nothing that was shared is looked at before the 18+ question is answered;
//   - a shared text, picture and chat export each go to the screen that reads them, are deleted
//     from the inbox once they are through, and send nothing by themselves;
//   - no service worker inside the app;
//   - "save a copy" hands the whole file over; closing the sheet is not called a success;
//   - "delete everything" empties the inbox too; when that fails all the rest is deleted, and the
//     page says what is left and how to get rid of it;
//   - with a notch and a home bar, nothing one can read or press lies under them.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { drawScreenshot } from './tour.mjs';

export class Failure extends Error {}
function check(condition, message) {
  if (!condition) throw new Failure(message);
}
function same(actual, expected, what) {
  const [a, e] = [JSON.stringify(actual), JSON.stringify(expected)];
  check(a === e, `${what}: expected ${e?.slice(0, 400)}, got ${a?.slice(0, 400)}`);
}
const SAMPLE = fileURLToPath(new URL('../../reference/examples/sample_chat.txt', import.meta.url));
/** An iPhone with a notch, in points. */
const TOP = 59;
const BOTTOM = 34;

export async function runShell(browser, { app, dev, viewport, shots }) {
  dev.setMode('ok');
  const context = await browser.newContext({ viewport, locale: 'en-GB', serviceWorkers: 'allow' });
  const posts = [];
  const errors = [];
  context.on('request', (r) => {
    if (r.method() !== 'GET' && r.method() !== 'OPTIONS') posts.push(r.url().slice(dev.origin.length));
  });

  // ---- the phone
  let inbox = [];
  const calls = [];
  const written = [];
  let sheet = 'saved';
  let clears = true;
  await context.exposeFunction('phoneCall', (plugin, method, options) => {
    calls.push(method === 'done' ? `done ${options.id}` : method === 'tap' ? `tap ${options.kind}` : method);
    check(plugin === 'Shell', `a call to the plugin ${plugin}`);
    switch (method) {
      case 'inbox':
        return { items: inbox.map(({ content: _content, type: _type, ...item }) => item) };
      case 'done':
        inbox = inbox.filter((i) => i.id !== options.id);
        return {};
      case 'clear':
        if (!clears) throw new Error('the folder is locked');
        inbox = [];
        return {};
      case 'write':
        if (options.first) written.length = 0;
        written.push(options.text);
        return {};
      case 'save':
        return { saved: sheet === 'saved' };
      default:
        return {};
    }
  });
  await context.addInitScript(() => {
    window.Capacitor = {
      isNativePlatform: () => true,
      nativePromise: (plugin, method, options) => window.phoneCall(plugin, method, options),
      addListener: (_plugin, _event, callback) => {
        window.phoneShared = callback;
        return { remove: async () => undefined };
      },
    };
  });
  await context.route('**/_shared_/*', (route) => {
    const item = inbox.find((i) => route.request().url().endsWith(`/${i.id}`));
    return item ? route.fulfill({ status: 200, contentType: item.type, body: item.content }) : route.fulfill({ status: 404, body: '' });
  });
  const put = (id, kind, name, type, content) => inbox.push({ id, kind, name, type, content, bytes: content.length, at: '2026-12-23T10:00:00Z', url: `${app.url}_shared_/${id}` });

  const page = await context.newPage();
  page.on('pageerror', (error) => /access control checks/i.test(error.message) || errors.push(error.message));
  const at = (selector, timeout = 30_000) =>
    page.locator(selector).first().waitFor({ timeout }).catch(async () => {
      throw new Failure(`[${calls.join()}; ${await page.locator('[data-shared]').count()} lines; ${errors.join()}] waited for ${selector} at ${page.url()}: ${(await page.locator('main').innerText().catch(() => '')).slice(0, 200)}`);
    });
  /** Something is shared while the app is open: iOS brings it to the front, the shell says so. */
  const arrive = () => page.evaluate(() => window.phoneShared());
  const openIt = () => page.locator('[data-shared] .answer button').nth(1).click();
  const notch = () =>
    page.addStyleTag({ content: `:root { --safe-top: ${TOP}px !important; --safe-bottom: ${BOTTOM}px !important; }` }).catch(() =>
      // (The page's own policy refuses a style element: set the two values the way a script may.)
      page.evaluate(([top, bottom]) => {
        document.documentElement.style.setProperty('--safe-top', `${top}px`);
        document.documentElement.style.setProperty('--safe-bottom', `${bottom}px`);
      }, [TOP, BOTTOM]),
    );
  /** What can be read or pressed under the clock or the home bar, at the top and the end. */
  async function clear(where) {
    await notch();
    const under = await page.evaluate(
      async ([top, bottom]) => {
        const found = [];
        const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const look = (what) => {
          for (const el of document.querySelectorAll('a, button, h1, h2, label, input, textarea, .topbar svg')) {
            const box = el.getBoundingClientRect();
            if (box.width === 0 || !el.checkVisibility()) continue;
            const fixed = el.closest('.nav, .update, dialog');
            if (what === 'top' && box.top < top - 1 && box.bottom > 0) found.push(`${el.tagName} "${(el.textContent || el.ariaLabel || '').slice(0, 20)}" under the clock`);
            if (box.bottom > innerHeight - bottom + 1 && box.top < innerHeight && (fixed || what === 'end')) {
              if (!fixed && document.querySelector('.nav')) continue; // it scrolls behind the navigation
              if (el.matches('.nav__item')) {
                const word = el.querySelector('span:last-child')?.getBoundingClientRect() ?? box;
                if (word.bottom <= innerHeight - bottom + 1) continue;
              }
              found.push(`${el.tagName} "${(el.textContent || '').slice(0, 20)}" under the home bar`);
            }
          }
        };
        scrollTo(0, 0);
        await frame();
        look('top');
        scrollTo(0, document.documentElement.scrollHeight);
        await frame();
        look('end');
        // Scrolled, the strip under the clock is the page's own colour, not somebody's words.
        const strip = getComputedStyle(document.querySelector('.app'), '::before');
        if (parseFloat(strip.height) !== top) found.push(`the strip under the clock is ${strip.height} high`);
        scrollTo(0, 0);
        return found;
      },
      [TOP, BOTTOM],
    );
    same(under, [], `${where}, what lies under the notch or the home bar`);
    if (shots) await page.screenshot({ path: `${shots}/shell-${where.replaceAll(' ', '-')}.png` });
  }

  try {
    // ---- shared first, then opened for the first time: the question stands before everything
    put('t1', 'text', 'text.txt', 'text/plain; charset=utf-8', 'are you free on friday? 🙂');
    await page.goto(app.url);
    await at('input[name="age"]');
    await page.waitForTimeout(500);
    same([calls, await page.locator('[data-shared]').count()], [[], 0], 'calls to the phone, and lines, before the age question was answered');
    await clear('first run');
    await page.locator('input[name="age"]').check();
    await page.locator('button[type="submit"]').click();
    await at('[data-shared="text"]');
    await clear('start with a shared text');

    // ---- a text: the message to answer. Nothing goes anywhere.
    await openIt();
    await at('[data-reply="ready"]');
    same(await page.locator('textarea').inputValue(), 'are you free on friday? 🙂', 'the shared text as the message');
    check(calls.includes('done t1'), 'the shared text was not deleted from the inbox');
    same(await page.locator('[data-shared]').count(), 0, 'lines left after the only item was opened');
    await clear('reply');

    // ---- a picture, while the app is open: to the preview, and only there can it be sent
    const picture = await drawScreenshot(page);
    put('p1', 'image', 'IMG_1.png', 'image/png', picture.buffer);
    await arrive();
    await at('[data-shared="image"]');
    await openIt();
    await at('.shot[data-ready]');
    check(calls.includes('done p1'), 'the shared picture was not deleted from the inbox');
    same(posts, [], 'POSTs before the picture was agreed to');
    await clear('picture');

    // ---- thrown away
    put('x1', 'file', 'somebody else.zip', 'application/zip', Buffer.from('no'));
    await arrive();
    await at('[data-shared="file"]');
    await page.locator('[data-shared] .answer button').first().click();
    await page.waitForFunction(() => !document.querySelector('[data-shared]'));
    check(calls.includes('done x1'), 'what was thrown away is still in the inbox');

    // ---- a chat export: through the same import as a picked file
    put('f1', 'file', 'WhatsApp Chat - Maya.txt', 'text/plain', readFileSync(SAMPLE));
    await arrive();
    await at('[data-shared="file"]');
    await openIt();
    await at('.choice', 90_000);
    await page.locator('.choice', { hasText: 'Leo Brandt' }).click();
    await page.locator('button[type="submit"]').click();
    await at('.stats');
    for (let i = 0; i < 40 && !calls.includes('done f1'); i++) await page.waitForTimeout(50);
    check(calls.includes('done f1'), 'the imported file was not deleted from the inbox');
    check(calls.includes('tap success'), 'no light tap for a finished import');
    await clear('overview');

    same(await page.evaluate(async () => (await navigator.serviceWorker?.getRegistrations())?.length ?? 0), 0, 'service workers inside the app');

    // ---- a copy of everything, through the phone's own sheet
    const settings = async () => {
      await page.goto(app.url + '#/settings');
      await at('[data-copy]');
    };
    await settings();
    await page.locator('[data-copy]').click();
    await page.locator('dialog[open] button').nth(1).click();
    await at('main .banner--good', 60_000);
    const copy = JSON.parse(written.join(''));
    same([copy.format, copy.chats.length], ['rumu-copy', 1], 'the copy handed to the phone');
    await page.reload();
    await settings();
    sheet = 'closed';
    await page.locator('[data-copy]').click();
    await page.locator('dialog[open] button').nth(1).click();
    await page.waitForFunction(() => !document.querySelector('dialog[open]'));
    same(await page.locator('main .banner').count(), 0, 'words after the sheet was closed without saving');
    await clear('settings');

    // ---- delete everything
    put('l1', 'file', 'left.zip', 'application/zip', Buffer.from('no'));
    clears = false;
    const wipe = async () => {
      await page.locator('button.row--danger').click();
      await page.locator('dialog[open] .btn--danger').click();
    };
    // The phone keeps what was shared: all the rest goes, and the page says what is left.
    await wipe();
    await at('input[name="age"]');
    await at('main .banner--bad');
    same(await page.locator('main .banner--good').count(), 0, '"everything was deleted" although something is left');
    check(/shared into RUMU was not/.test(await page.locator('main .banner--bad').textContent()), 'what is left is not said');
    await clear('first run, something left');
    await page.reload();
    await at('input[name="age"]');
    await page.locator('input[name="age"]').check();
    await page.locator('button[type="submit"]').click();
    // As the page said: RUMU offers it again, and it can be thrown away.
    await at('[data-shared="file"]');
    await page.goto(app.url + '#/chats');
    await at('.empty');
    same(await page.locator('.chat-item').count(), 0, 'chats after "delete everything", with a locked inbox');
    await page.locator('[data-shared] .answer button').first().click();
    await page.waitForFunction(() => !document.querySelector('[data-shared="file"]'));
    same(inbox.length, 0, 'items in the inbox after it was thrown away');
    // And when nothing stands in the way, nothing is left.
    put('l2', 'file', 'left.zip', 'application/zip', Buffer.from('no'));
    clears = true;
    await settings();
    await wipe();
    await at('main .banner--good');
    same(inbox.length, 0, 'items left in the inbox after "delete everything"');

    same(posts, [], 'POSTs in all of this');
    same(errors, [], 'errors on the page');
    return { posts: 0, health: 0 };
  } finally {
    await context.close();
  }
}
