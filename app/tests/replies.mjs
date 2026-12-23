// The reply helper in a real browser, on an app BUILT with a backend configured, talking to
// backend/dev-server.mjs. Run by smoke.mjs, like narrative.mjs.
//
// What it proves (the privacy rule, for replies):
//   - writing, choosing a chat and a tone, and the stop coach send nothing about the chat: the
//     only request before "Agree and send" is one GET /v1/health with no body;
//   - the preview is the request the core builds for this chat and message, and what is sent
//     is, byte for byte, what is left on the preview after switching parts off;
//   - one press is one POST, in every mode; nothing is ever sent again by itself;
//   - a message that calls for a stop never becomes a request;
//   - a standing agreement skips the preview until it is taken back, then it is there again;
//   - with a request on its way: stop, delete the chat, delete everything, take the agreement
//     back, say that you are the other person in a second tab. In each case the late answer is
//     neither shown nor kept;
//   - a picture is sent as it is shown: trimmed, and without what the file knew about the place
//     it was taken; what comes back can be corrected and only the corrected text goes on;
//   - no request goes to any other origin.

export class Failure extends Error {}
function check(condition, message) {
  if (!condition) throw new Failure(message);
}
function same(actual, expected, what) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  check(a === e, `${what}: expected ${e?.slice(0, 600)}, got ${a?.slice(0, 600)}`);
}

const ME = 'Leo Brandt';
const THEM = 'Maya Ortiz';
/** The message that is pasted; smoke.mjs gives the same one to the core for the expected body. */
export const MESSAGE = 'are you coming over tonight?';
/** One that must stop on the device (a refusal in plain words). */
const REFUSAL = 'please stop texting me';
/** Hidden in the picture file: must never be in what is sent. */
const HIDDEN = 'HIDDEN-40.4168N-3.7038W';

/** Records in the stores of the reply helper, and the chats. */
function counts() {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('rumu');
    // Looking must not leave anything behind: opening a database that was deleted makes an
    // empty one, which the app would then take for its own.
    let made = false;
    open.onupgradeneeded = () => (made = true);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const names = ['chats', 'replies', 'replyConsents'].filter((n) => db.objectStoreNames.contains(n));
      const out = { chats: 0, replies: 0, replyConsents: 0 };
      if (names.length === 0) {
        db.close();
        if (!made) return resolve(out);
        const gone = indexedDB.deleteDatabase('rumu');
        gone.onsuccess = gone.onerror = () => resolve(out);
        return;
      }
      const tx = db.transaction(names, 'readonly');
      for (const n of names) tx.objectStore(n).count().onsuccess = (e) => (out[n] = e.target.result);
      tx.oncomplete = () => (db.close(), resolve(out));
      tx.onerror = () => reject(tx.error);
    };
  });
}

/** A JPEG of a made-up chat, drawn in the page, with a description and a place in its EXIF. */
async function pictureFile(page) {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1179;
    canvas.height = 2556;
    const c = canvas.getContext('2d');
    c.fillStyle = '#ece5dd';
    c.fillRect(0, 0, 1179, 2556);
    c.fillStyle = '#c00000';
    c.fillRect(0, 0, 1179, 255); // the bar with the name and the photo
    c.fillStyle = '#ffffff';
    c.fillRect(40, 400, 700, 120);
    c.fillStyle = '#111111';
    c.font = '48px sans-serif';
    c.fillText('coffee on thursday?', 70, 475);
    return canvas.toDataURL('image/jpeg', 0.9).split(',')[1];
  });
  const jpeg = Buffer.from(base64, 'base64');
  const text = Buffer.from(HIDDEN + '\0', 'latin1');
  // TIFF, little-endian: one tag, ImageDescription (0x010E), pointing at the text.
  const tiff = Buffer.alloc(8 + 2 + 12 + 4);
  tiff.write('II', 0, 'latin1');
  tiff.writeUInt16LE(42, 2);
  tiff.writeUInt32LE(8, 4);
  tiff.writeUInt16LE(1, 8);
  tiff.writeUInt16LE(0x010e, 10);
  tiff.writeUInt16LE(2, 12);
  tiff.writeUInt32LE(text.length, 14);
  tiff.writeUInt32LE(26, 18);
  const exif = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff, text]);
  const head = Buffer.from([0xff, 0xe1, 0, 0]);
  head.writeUInt16BE(exif.length + 2, 2);
  return Buffer.concat([jpeg.subarray(0, 2), head, exif, jpeg.subarray(2)]);
}

/**
 * @param {import('playwright').Browser} browser
 * @param {{ app: { url: string, origin: string }, dev: { origin: string, setMode: (mode: string) => void },
 *           expected: { replyJson: string }, viewport: { width: number, height: number }, engineName: string }} options
 */
export async function runReplies(browser, { app, dev, expected, viewport, engineName }) {
  const context = await browser.newContext({ viewport, locale: 'en-GB', serviceWorkers: 'allow', ...(engineName === 'chromium' ? { permissions: ['clipboard-read', 'clipboard-write'] } : {}) });
  const errors = [];
  const backend = [];
  const foreign = [];
  context.on('request', (request) => {
    const url = request.url();
    if (url.startsWith('data:') || url.startsWith('blob:')) return;
    if (url.startsWith(dev.origin + '/')) return void backend.push([request.method(), url.slice(dev.origin.length), request.postData()]);
    if (!url.startsWith(app.origin + '/')) foreign.push(url);
    else if (request.method() !== 'GET') foreign.push(`${request.method()} ${url}`);
  });
  const watch = (page) => {
    page.on('console', (message) => {
      if (message.type() !== 'error') return;
      if (message.location().url.startsWith(dev.origin) || message.text().includes(dev.origin)) return;
      if (/Failed to load resource|ERR_|access control checks|NetworkError|Load failed/i.test(message.text())) return;
      errors.push(message.text());
    });
    page.on('pageerror', (error) => {
      // WebKit reports a health check that was cut off by leaving the page as an error of its own.
      if (/access control checks/i.test(error.message)) return;
      errors.push(`uncaught: ${error.message}`);
    });
  };
  const page = await context.newPage();
  watch(page);

  const posts = () => backend.filter(([method]) => method === 'POST');
  const answer = (state, timeout = 60_000) =>
    page.locator(`[data-answer="${state}"]`).waitFor({ timeout }).catch(async () => {
      const now = await page.evaluate(() => document.querySelector('[data-answer], [data-stop], [data-reply], [data-preview]')?.outerHTML.slice(0, 160) ?? location.hash);
      throw new Failure(`waited for the answer "${state}", the page is at ${now}`);
    });
  async function fits(screen) {
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(over <= 0, `the ${screen} screen scrolls sideways by ${over}px`);
  }
  async function importSample(p) {
    await p.goto(app.url);
    await p.locator('input[type="checkbox"]').check();
    await p.locator('button[type="submit"]').click();
    await p.locator('[data-door="sample"]').click();
    await p.locator('.stats [data-stat="messages"]').waitFor({ timeout: 90_000 });
  }
  /** On the writing screen: paste and press the button. */
  async function write(text) {
    await page.goto(app.url + '#/reply');
    await page.locator('[data-reply="ready"]').waitFor({ timeout: 20_000 });
    await page.locator('textarea').fill(text);
    await page.locator('form button[type="submit"]').click();
  }
  async function toPreview(text = MESSAGE) {
    await write(text);
    await page.locator('[data-preview]').waitFor({ timeout: 60_000 });
  }
  /** Until the backend has heard this many POSTs (the page may still show the answer before). */
  async function posted(n) {
    for (let i = 0; i < 200 && posts().length < n; i++) await page.waitForTimeout(50);
  }
  const shown = () => page.evaluate(() => JSON.stringify(JSON.parse(document.querySelector('[data-raw] pre').textContent)));

  try {
    // ---- before anything is agreed
    await importSample(page);
    same(backend, [], 'requests to the backend before the reply helper was opened');
    await page.locator('.nav a[href="#/reply"]').click();
    await page.locator('[data-reply="ready"]').waitFor({ timeout: 20_000 });
    same(backend.map(([m, p, b]) => [m, p, b]), [['GET', '/v1/health', null]], 'requests on opening the reply helper');
    same(await page.locator('[data-chat] .row__title').textContent(), THEM, 'the chat chosen to begin with');
    await fits('writing');
    await page.locator('textarea').fill(MESSAGE);
    await page.locator('form button[type="submit"]').click();
    await page.locator('[data-preview]').waitFor({ timeout: 60_000 });
    await fits('preview');
    same(await shown(), expected.replyJson, 'the preview vs the request the core builds for this chat and message');
    same(posts(), [], 'POSTs before agreeing');
    check(!(await shown()).includes(THEM), 'the preview holds the other person\'s name outside the messages');

    // ---- switch parts off, agree: one POST, and it is what is left
    await page.locator('[data-part="them"] input[role="switch"]').click();
    const moments = await page.locator('[data-moment]').count();
    if (moments > 0) await page.locator('[data-moment] input[role="switch"]').first().click();
    const left = await shown();
    const parts = JSON.parse(left);
    check(parts.them === undefined, 'a part that was switched off is still in what would be sent');
    same(parts.moments?.length ?? 0, Math.max(0, moments - 1), 'earlier moments left after switching one off');
    await page.locator('[data-agree]').click();
    await answer('done');
    same(posts().map(([, path]) => path), ['/v1/replies'], 'POSTs after agreeing once');
    check(posts()[0][2] === left, 'the POST body is not byte for byte what the preview showed');
    await fits('drafts');

    // ---- three drafts, each with something it rests on
    same(await page.locator('.draft').count(), 3, 'drafts from an honest service');
    await page.locator('.draft details.rests summary').first().click();
    check((await page.locator('.draft [data-basis]').count()) >= 3, 'a draft rests on nothing');
    if (engineName === 'chromium') {
      await page.locator('.draft .draft__actions .btn').first().click();
      await page.locator('.draft [role="status"] p').first().waitFor();
      same(await page.evaluate(() => navigator.clipboard.readText()), await page.locator('.draft__text').first().textContent(), 'what "Copy" put on the clipboard');
    }
    await page.locator('.draft .toggle').first().click();
    same(await page.locator('.draft .toggle').first().getAttribute('aria-pressed'), 'true', 'a pressed thumb');
    same((await page.evaluate(counts)).replies, 1, 'sets of replies kept on the device');
    same(posts().length, 1, 'POSTs after copying and a thumb');
    same(await page.evaluate(() => [localStorage.length, sessionStorage.length, document.cookie.length]), [0, 0, 0], 'localStorage, sessionStorage, cookies');

    // ---- one step back is the message, still there; "try again" is one more POST
    await page.goBack();
    await page.locator('[data-reply]').waitFor();
    same(await page.locator('textarea').inputValue(), MESSAGE, 'the message after going back');
    await page.goForward();
    await answer('done');
    await page.locator('.tones .choice').nth(1).click();
    await page.locator('[aria-labelledby="again"] .btn--primary').click();
    await posted(2);
    await answer('done');
    same(posts().length, 2, 'POSTs after "try again"');
    const second = JSON.parse(posts()[1][2]);
    same(second.vibe, 'playful', 'the tone of the second request');
    check(second.avoid?.length === 3 && second.them === undefined, 'the second request does not name the drafts already shown, or brought back what was switched off');

    // ---- faulty services: what fails the check is counted and never shown
    const one = async (mode, state) => {
      dev.setMode(mode);
      const before = posts().length;
      await toPreview();
      await page.locator('[data-agree]').click();
      await answer(state);
      same(posts().length, before + 1, `POSTs in mode ${mode}`);
    };
    for (const [mode, reason] of [['wrong-basis', 'basis'], ['invented-fact', 'invented'], ['forbidden-tactic', 'tactic']]) {
      await one(mode, 'done');
      same([await page.locator('.draft').count(), await page.locator('[data-withheld]').getAttribute('data-withheld')], [2, '1'], `drafts shown and held back in mode ${mode}`);
      same(await page.locator('[data-reason]').getAttribute('data-reason'), reason, `why, in mode ${mode}`);
    }
    await one('all-rejected', 'failed');
    same(await page.locator('.draft').count(), 0, 'drafts shown when none passed');
    await one('malformed', 'failed');
    check((await page.locator('[data-error="unreadable"]').count()) === 1, 'half an answer did not give "could not be read"');
    dev.setMode('model-stop');
    const LEAVE_IT = 'i think we both know where this goes';
    await toPreview(LEAVE_IT);
    await page.locator('[data-agree]').click();
    await page.locator('[data-stop-by="model"]').waitFor({ timeout: 60_000 });
    same(await page.locator('.draft').count(), 0, 'drafts shown after the model said to leave it');
    dev.setMode('ok');
    // The same words once more, to a model that would answer this time: it is not asked.
    const asked = posts().length;
    await write(LEAVE_IT.toUpperCase());
    await page.locator('[data-stop-by="model"]').waitFor({ timeout: 60_000 });
    same(posts().length, asked, 'POSTs after asking again what the model said to leave');

    // ---- the stop coach: on the device, no request, no way around
    let before = backend.length;
    await write(REFUSAL);
    await page.locator('[data-stop="said-no"][data-stop-by="device"]').waitFor({ timeout: 60_000 });
    await fits('stop coach');
    same(await page.locator('main button, main a').count(), 1, 'ways on from the stop coach');
    same(backend.slice(before).filter(([m]) => m !== 'GET'), [], 'requests after a message that calls for a stop');
    await page.goto(app.url + '#/reply/send');
    await page.locator('[data-reply]').waitFor();
    same(posts().length, backend.filter(([m]) => m === 'POST').length, 'POSTs');

    // ---- a standing agreement skips the preview; taking it back brings it back
    await toPreview();
    await page.locator('[data-remember]').check();
    await page.locator('[data-agree]').click();
    await answer('done');
    before = posts().length;
    await write('ok and saturday?');
    await answer('done');
    same(posts().length, before + 1, 'POSTs under a standing agreement');
    same(JSON.parse(posts().at(-1)[2]).incoming.text, 'ok and saturday?', 'the message sent under it');
    await page.goto(app.url + '#/settings');
    await page.locator('[data-reply-chat] button').click();
    await page.locator('section[aria-labelledby="settings-reply"] .banner--good').waitFor();
    same((await page.evaluate(counts)).replyConsents, 0, 'standing agreements after taking it back');
    await toPreview('and sunday?');
    same(posts().length, before + 1, 'POSTs after the agreement was taken back');

    // ---- the ground moves while a request is on its way
    const kept = (await page.evaluate(counts)).replies;
    const underway = async (mode = 'slow') => {
      dev.setMode(mode);
      await toPreview();
      await page.locator('[data-agree]').click();
      await answer('sending');
      await page.waitForFunction(() => document.querySelector('.steps li[data-state="current"]') !== null);
    };
    const settled = () => page.waitForTimeout(4_000);
    await underway('stall-body');
    await page.locator('[data-answer="sending"] .btn--quiet').click();
    await answer('stopped', 5_000);
    same((await page.evaluate(counts)).replies, kept, 'sets kept after stopping a stalled answer');

    await underway();
    const tab = await context.newPage();
    watch(tab);
    await tab.goto(app.url + '#/chats');
    const id = await tab.locator('.chat-item a').getAttribute('href');
    await tab.goto(`${app.url}${id}/you`);
    await tab.locator('.choice', { hasText: THEM }).click();
    await tab.locator('button[type="submit"]').click();
    await tab.locator('.stats').waitFor({ timeout: 60_000 });
    await settled();
    same((await page.evaluate(counts)).replies, 0, 'sets kept after "you" became the other person in a second tab');
    same(await page.locator('.draft').count(), 0, 'drafts in the wrong voice on the page');
    await tab.close();
    await page.reload();

    await underway();
    await page.goto(app.url + '#/chats');
    await page.locator('.chat-item__delete').click();
    await page.locator('dialog[open] .btn--danger').click();
    await settled();
    same(await page.evaluate(counts), { chats: 0, replies: 0, replyConsents: 0 }, 'what is kept after deleting the chat with a request on its way');
    await page.goto(app.url + '#/reply');
    same(await page.locator('textarea').inputValue(), '', 'the message of a deleted chat');

    // ---- with no chat at all: preview every time, nothing to remember, delete everything
    dev.setMode('ok');
    await toPreview();
    same(await page.locator('[data-remember]').count(), 0, 'a "skip this page" box without a chat');
    same(Object.keys(JSON.parse(await shown())).filter((k) => ['style', 'them', 'moments', 'evidence'].includes(k)), [], 'chat parts in a request without a chat');
    await page.locator('[data-agree]').click();
    await answer('done');
    same((await page.evaluate(counts)).replies, 1, 'sets kept without a chat');
    await underway();
    await page.goto(app.url + '#/settings');
    await page.locator('button.row--danger').click();
    await page.locator('dialog[open] .btn--danger').click();
    await page.locator('main .banner--good').waitFor();
    await settled();
    same(await page.evaluate(counts), { chats: 0, replies: 0, replyConsents: 0 }, 'what is kept after deleting everything with a request on its way');

    // ---- a picture
    dev.setMode('ok');
    await page.locator('input[type="checkbox"]').check();
    await page.locator('button[type="submit"]').click();
    await page.locator('[data-door="chat"]').waitFor();
    await page.goto(app.url + '#/reply/picture');
    await page.locator('[data-picture="pick"]').waitFor({ timeout: 20_000 });
    before = posts().length;
    const file = await pictureFile(page);
    check(file.includes(HIDDEN), 'the test picture does not carry the hidden text it should');
    await page.locator('input[type="file"]').setInputFiles({ name: 'IMG_0001.jpg', mimeType: 'image/jpeg', buffer: file });
    await page.locator('.shot[data-ready="true"] img').waitFor();
    await fits('picture');
    // Cut a tenth off the top with the keyboard: the red bar goes.
    const top = page.locator('input[type="range"]').first();
    await top.focus();
    for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowRight');
    same(await top.inputValue(), '10', 'the top slider after ten key presses');
    await page.locator('.shot[data-ready="true"] img').waitFor();
    same(posts().length, before, 'POSTs before "Send this picture"');
    const src = await page.locator('.shot img').getAttribute('src');
    await page.locator('[data-agree]').click();
    await page.locator('[data-picture="check"]').waitFor({ timeout: 60_000 });
    same(posts().slice(before).map(([, path]) => path), ['/v1/read-screenshot'], 'POSTs for one picture');
    const body = JSON.parse(posts().at(-1)[2]);
    same(Object.keys(body).sort(), ['image', 'v'], 'the keys of what was sent for a picture');
    check(src === `data:image/jpeg;base64,${body.image.data}`, 'the picture that was sent is not the one that was shown');
    const bytes = Buffer.from(body.image.data, 'base64');
    check(!bytes.includes(HIDDEN) && !bytes.includes('Exif'), 'the picture that was sent still carries what the file knew');
    check(bytes.length <= 900 * 1024, `the picture that was sent weighs ${bytes.length} bytes`);
    const [width, height, red] = await page.evaluate(async (url) => {
      const image = new Image();
      image.src = url;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const c = canvas.getContext('2d');
      c.drawImage(image, 0, 0);
      const [r, g] = c.getImageData(20, 4, 1, 1).data;
      return [image.width, image.height, r > 150 && g < 80];
    }, src);
    check(Math.max(width, height) <= 1568 && !red, `the trimmed bar is still in the picture (${width}x${height})`);

    // ---- what was read is corrected, and only the corrected text goes on
    await fits('reading');
    const rows = await page.locator('[data-row]').count();
    check(rows > 0, 'nothing was read in the picture');
    for (let i = 0; i < rows; i++) if ((await page.locator('[data-row]').nth(i).getAttribute('data-row')) === 'unknown') await page.locator('[data-row]').nth(i).locator('.seg__option').first().click();
    await page.locator('[data-row]').last().locator('.seg__option').first().click();
    await page.locator('[data-row]').last().locator('textarea').fill('corrected by hand');
    await page.locator('main .btn--primary').click();
    await page.locator('[data-reply]').waitFor();
    check((await page.locator('textarea').first().inputValue()).endsWith('corrected by hand'), 'the corrected text did not arrive in the message');
    same(posts().length, before + 1, 'POSTs after correcting what was read');

    // ---- offline: no drafts, and the half that lives on the device
    await context.setOffline(true);
    await page.locator('[data-reply="offline"]').waitFor({ timeout: 10_000 });
    await page.locator('form button[type="submit"]').click();
    await answer('local');
    await context.setOffline(false);

    same(foreign, [], 'requests to any origin other than the app and its backend');
    const allowed = new Set(['POST /v1/replies', 'POST /v1/read-screenshot', 'GET /v1/health']);
    const odd = backend.filter(([m, p]) => m !== 'OPTIONS' && !allowed.has(`${m} ${p}`));
    same(odd.map(([m, p]) => `${m} ${p}`), [], 'unexpected requests to the backend');
    check(backend.every(([m, , data]) => m === 'POST' || data === null), 'a request other than a POST carried a body');
    same(errors, [], 'console errors');
    return { posts: posts().length, health: backend.filter(([m]) => m === 'GET').length };
  } finally {
    dev.setMode('ok');
    await context.close();
  }
}
