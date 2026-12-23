// Bringing chats in, in a real browser, on the build without a backend. Run by smoke.mjs, once
// per engine.
//
// What it proves:
//   - an Instagram archive opens as a list of the chats between two people, latest first, with
//     names and accents whole; what is left out is said; nothing is stored before one is picked;
//   - of the chats that were not picked, not one word is on the device afterwards;
//   - the owner of the archive is chosen beforehand on "which one is you", and it says why;
//   - web pages instead of JSON are recognised, and the way out is given;
//   - a Telegram export opens;
//   - a newer WhatsApp export is recognised as the stored chat, the numbers in the question are
//     right, and after "Update it" every headline number is what the core computes for the whole;
//   - the same file once more asks nothing and changes nothing;
//   - no request goes to any other origin, and none carries data.

import { INSTAGRAM, instagramHtmlZip, instagramZip, longInstagramZip, telegramJson, whatsapp } from './exports.mjs';

export class Failure extends Error {}
function check(condition, message) {
  if (!condition) throw new Failure(message);
}
function same(actual, expected, what) {
  const [a, e] = [JSON.stringify(actual), JSON.stringify(expected)];
  check(a === e, `${what}: expected ${e}, got ${a}`);
}

/** Every string and every piece of text on the device, in one string. */
function everythingStored() {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('rumu');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction([...db.objectStoreNames], 'readonly');
      let all = '';
      const add = (x) => {
        if (typeof x === 'string') all += `${x}\n`;
        else if (Object.prototype.toString.call(x) === '[object Uint8Array]') all += `${new TextDecoder().decode(x)}\n`;
        else if (Array.isArray(x)) x.forEach(add);
        else if (x && typeof x === 'object' && !ArrayBuffer.isView(x)) for (const [k, v] of Object.entries(x)) { all += `${k}\n`; add(v); }
      };
      for (const name of db.objectStoreNames) {
        const get = tx.objectStore(name).getAll();
        get.onsuccess = () => add(get.result);
      }
      tx.oncomplete = () => { db.close(); resolve(all); };
      tx.onerror = () => reject(tx.error);
    };
  });
}

export async function runImport(browser, { server, expected, viewport, readOverview }) {
  const context = await browser.newContext({ viewport, locale: 'en-GB', timezoneId: 'UTC' });
  const errors = [];
  const foreign = [];
  context.on('request', (request) => {
    const url = request.url();
    if (url.startsWith('data:') || url.startsWith('blob:')) return;
    if (!url.startsWith(`${server.origin}/`) || request.method() !== 'GET') foreign.push(`${request.method()} ${url}`);
  });
  const page = await context.newPage();
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  page.on('pageerror', (error) => errors.push(`uncaught: ${error.message}`));

  const give = async (file) => {
    await page.goto(`${server.url}#/import`);
    await page.locator('.picker').waitFor();
    await page.locator('input[type="file"]').setInputFiles(file);
  };
  const text = (selector) => page.locator(selector).first().textContent();
  const fits = async (where) => {
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(over <= 0, `${where} scrolls sideways by ${over}px`);
  };
  const stored = () => page.evaluate(everythingStored);

  try {
    await page.goto(server.url);
    await page.locator('input[name="age"]').check();
    await page.locator('button[type="submit"]').click();
    await page.locator('[data-door="chat"]').waitFor();

    // ---- Instagram
    await give(instagramZip());
    await page.locator('[data-choose]').waitFor({ timeout: 30_000 });
    same(await page.locator('[data-pick] .row__title').allTextContents(), INSTAGRAM.names, 'the chats to choose from');
    same(await text('[data-pick]:nth-child(1) .row__meta'), '2 messages, until 10 Mar 2025', 'what the list says about a chat');
    const main = await text('main');
    check(main.includes('This file holds 3 chats between two people.') && main.includes('1 group chat is left out.') && main.includes('1 chat is left out because only one person wrote in it.'), `what is left out is not said: ${main}`);
    await fits('the list of chats');
    check(!(await stored()).includes('Brandt'), 'something is stored before a chat was picked');
    await page.locator('[data-pick]', { hasText: 'Tomás' }).click();
    await page.locator('.choice').first().waitFor();
    same(await page.locator('.choice input:checked').evaluateAll((all) => all.map((el) => el.value)), [INSTAGRAM.owner], 'who is chosen beforehand');
    check((await text('main')).includes('Already chosen, because this name is in every chat of that file.'), 'why somebody is chosen beforehand is not said');
    await page.locator('button[type="submit"]').click();
    same((await readOverview(page)).heading, 'You and Tomás 🌵', 'the overview of the picked chat');
    same((await readOverview(page)).raw.messages, '4', 'its messages');
    const kept = await stored();
    check(kept.includes('mañana ❤️'), 'the picked chat is not stored as it was written');
    for (const word of [INSTAGRAM.unpicked, '蓮', 'who drives', 'Shop']) check(!kept.includes(word), `"${word}" of a chat that was not picked is on the device`);

    await give(longInstagramZip());
    await page.locator('[data-choose="40"]').waitFor({ timeout: 30_000 });
    await page.locator('main input').fill('PERSON 17');
    same(await page.locator('[data-pick] .row__title').allTextContents(), ['Person 17'], 'the search');
    await page.locator('main .btn--quiet').click();
    await page.locator('.picker').waitFor();

    await give(instagramHtmlZip());
    await page.locator('.banner--bad').waitFor({ timeout: 30_000 });
    check((await text('.banner--bad')).includes('RUMU needs JSON'), 'web pages were not recognised');

    // ---- Telegram
    await give(telegramJson());
    await page.locator('.choice', { hasText: INSTAGRAM.owner }).click({ timeout: 30_000 });
    await page.locator('button[type="submit"]').click();
    same((await readOverview(page)).heading, 'You and Mira Holt', 'the overview of the Telegram chat');

    // ---- WhatsApp, and then a newer export of the same chat
    const OLDER = 6000;
    await give(whatsapp({ lines: OLDER }));
    await page.locator('.choice', { hasText: INSTAGRAM.owner }).click({ timeout: 60_000 });
    await page.locator('button[type="submit"]').click();
    await page.locator('h1', { hasText: expected.them }).waitFor({ timeout: 60_000 });
    const before = Number((await readOverview(page)).raw.messages);
    const all = Number(expected.raw.messages);
    check(before > 1000 && before < all, `the older export holds ${before} messages, the newer ${all}`);

    await give(whatsapp());
    await page.locator('[data-known="same"]').waitFor({ timeout: 60_000 });
    const int = (n) => new Intl.NumberFormat('en-US').format(n);
    check((await text('main')).includes(`New messages: ${int(all - before)}. Already here: ${int(before)}.`), `the numbers in the question are wrong: ${await text('main')}`);
    await fits('the question about a newer export');
    await page.locator('[data-known] .btn--primary').click();
    await page.locator('main .banner--good').waitFor({ timeout: 60_000 });
    same(await text('main .banner--good'), `${int(all - before)} new messages added. ${int(before)} were already here.`, 'what the update says it did');
    const after = await readOverview(page);
    same([after.raw, after.share, after.flags], [expected.raw, String(expected.share), expected.flags], 'the numbers after the update vs the core on the whole chat');
    await page.goto(`${server.url}#/chats`);
    await page.locator('.chat-item').first().waitFor();
    same(await page.locator('.chat-item').count(), 3, 'chats after the update');
    await page.goto(server.url);
    await readOverview(page);
    same(await page.locator('main .banner--good').count(), 0, 'the news of the update, told a second time');

    await give(whatsapp());
    await page.locator('main .banner--good').waitFor({ timeout: 60_000 });
    same(await text('main .banner--good'), `Nothing new. All ${int(all)} messages were already here.`, 'the same file once more');
    same((await readOverview(page)).raw, expected.raw, 'the numbers after the same file once more');

    same(foreign, [], 'requests that leave or carry data');
    same(errors, [], 'console errors');
  } finally {
    await context.close();
  }
}
