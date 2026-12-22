// The consent and narrative flow in a real browser, on an app BUILT with a narrator backend
// configured, talking to backend/dev-server.mjs (the same routes as the Worker, answered by a
// deterministic fake narrator with switchable faults). Run by smoke.mjs.
//
// What it proves (the section-2 privacy rule):
//   - nothing goes to the backend while the chat is imported and the report is read;
//   - opening the written report's screen sends one GET /v1/health with no body and no query;
//   - the consent screen sends nothing;
//   - "Agree and send" sends exactly one POST, whose body is byte for byte the request the
//     core builds for this chat and matches what the consent screen showed;
//   - no request ever goes to any origin other than the app's and the configured backend's;
//   - a wrong number, an invented quote and a message given to the wrong writer are withheld,
//     a malformed answer is an error, and
//     every further attempt is again exactly one POST;
//   - a stored report is shown again after a reload without asking the backend anything.

/** Thrown for a failed expectation, so smoke.mjs prints the message without a stack. */
export class Failure extends Error {}
function check(condition, message) {
  if (!condition) throw new Failure(message);
}
function same(actual, expected, what) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  check(a === e, `${what}: expected ${e}, got ${a}`);
}

const ME = 'Leo Brandt';

/** How many records each of RUMU's stores holds in this browser profile. */
function storeCounts() {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('rumu');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const names = Array.from(db.objectStoreNames);
      const counts = {};
      if (names.length === 0) {
        db.close();
        return resolve(counts);
      }
      const tx = db.transaction(names, 'readonly');
      for (const name of names) {
        const request = tx.objectStore(name).count();
        request.onsuccess = () => (counts[name] = request.result);
      }
      tx.oncomplete = () => {
        db.close();
        resolve(counts);
      };
      tx.onerror = () => reject(tx.error);
    };
  });
}
/** Another origin (nothing listens there). The app must not be able to reach it. */
const BLOCKED_PROBE = 'http://127.0.0.1:9/';

/**
 * @param {import('playwright').Browser} browser
 * @param {{ app: { url: string, origin: string }, dev: { origin: string, setMode: (mode: string) => void },
 *           expected: { requestJson: string, share: string, starts: string, ledgerTop: string, them: string },
 *           viewport: { width: number, height: number } }} options
 */
export async function runNarrative(browser, { app, dev, expected, viewport }) {
  const context = await browser.newContext({ viewport, locale: 'en-GB', serviceWorkers: 'allow' });
  const errors = [];
  /** Every request to the backend, in order: [method, path + query, body]. */
  const backend = [];
  const foreign = [];
  context.on('request', (request) => {
    const url = request.url();
    if (url.startsWith('data:') || url.startsWith('blob:')) return;
    if (url.startsWith(BLOCKED_PROBE)) return; // sent on purpose below, to see it refused
    if (url.startsWith(dev.origin + '/')) {
      backend.push([request.method(), url.slice(dev.origin.length), request.postData()]);
      return;
    }
    if (!url.startsWith(app.origin + '/')) foreign.push(url);
    else if (request.method() !== 'GET') foreign.push(`${request.method()} ${url}`);
  });
  const page = await context.newPage();
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    // The browser reports the backend's error answers (4xx, 5xx, a dropped connection), which
    // this test causes on purpose. Anything else is a real error.
    if (message.location().url.startsWith(dev.origin) || message.text().includes(dev.origin)) return;
    if (/Failed to load resource|ERR_|access control checks/i.test(message.text())) return;
    if (message.text().includes(BLOCKED_PROBE)) return; // the refusal we ask for at the end
    errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(`uncaught: ${error.message}`));

  const posts = () => backend.filter(([method]) => method === 'POST');
  const others = () => backend.filter(([method]) => method !== 'POST' && method !== 'OPTIONS');
  const state = (value, timeout = 60_000) =>
    page.locator(`[data-narrative="${value}"]`).waitFor({ timeout }).catch(async () => {
      const now = await page.locator('[data-narrative]').getAttribute('data-narrative').catch(() => 'no narrative screen');
      throw new Failure(`waited for the written report to be "${value}", it is "${now}" (mode: see the step before)`);
    });

  async function fits(screen) {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(overflow <= 0, `the ${screen} screen scrolls sideways by ${overflow}px`);
  }

  /** From the report or an error state: open consent again and agree. One more POST. */
  async function agreeAgain() {
    const before = posts().length;
    await page.locator('.answer a.btn').click();
    await page.locator('[data-consent="ready"]').waitFor();
    same(posts().length, before, 'POSTs sent by opening the consent screen again');
    await page.locator('[data-agree]').click();
  }

  try {
    // ---- import and read the full report: the backend hears nothing
    await page.goto(app.url);
    await page.locator('input[type="checkbox"]').check();
    await page.locator('button[type="submit"]').click();
    await page.locator('.sample button').click();
    await page.locator('.choice').first().waitFor({ timeout: 90_000 });
    await page.locator('.choice', { hasText: ME }).click();
    await page.locator('button[type="submit"]').click();
    await page.locator('.stats [data-stat="messages"]').waitFor({ timeout: 90_000 });

    await page.locator('[data-part="balance"]').click();
    await page.locator('[data-section="share"]').waitFor();
    same(await page.locator('h1').textContent(), 'Balance', 'first report screen');
    same(await page.locator('[data-section="share"]').getAttribute('data-raw'), expected.share, 'text messages you/them vs the core');
    same(await page.locator('[data-section="starts"]').getAttribute('data-raw'), expected.starts, 'conversations started you/them vs the core');
    check((await page.locator('#chart-share-title ~ svg.chart line.half').count()) > 5, 'the share chart drew no half-way lines');
    await fits('balance');
    await page.locator('.pager__next').click();
    await page.locator('[data-section="quiet"]').waitFor();
    same(await page.locator('h1').textContent(), 'Rhythm', 'second report screen');
    check((await page.locator('svg.chart').count()) === 3, 'the rhythm screen should draw three charts');
    await fits('rhythm');
    await page.locator('.pager__next').click();
    await page.locator('[data-section="ledger"]').waitFor();
    same(await page.locator('.ledger__row').first().getAttribute('data-raw'), expected.ledgerTop, 'the most used phrase you/them vs the core');
    check((await page.locator('svg.chart .line-a').count()) === 1, 'the warmth chart drew no line');
    await fits('warmth');
    await page.locator('.pager__next').click();
    await page.locator('[data-section="calls"]').waitFor();
    check((await page.locator('ol.ranks li').count()) > 10, 'the words screen lists too few words and emoji');
    check((await page.locator('.msg').count()) >= 2, 'the words screen shows no longest messages');
    await fits('words');
    same(backend, [], 'requests to the backend before the written report was opened');

    // ---- the written report's screen: one health check, nothing about the chat
    await page.goto(app.url + '#/');
    await page.locator('[data-part="narrative"]').click();
    await state('ready');
    same(others(), [['GET', '/v1/health', null]], 'requests to the backend on opening the written report');
    same(posts(), [], 'POSTs before consent');

    // ---- the consent screen: shows the request, sends nothing
    await page.locator('a.btn--primary').click();
    await page.locator('[data-consent="ready"]').waitFor({ timeout: 60_000 });
    await fits('consent');
    const shown = await page.evaluate(() => ({
      stats: JSON.parse(document.querySelector('pre.raw').textContent),
      excerpts: Array.from(document.querySelectorAll('[data-excerpt]')).map((el) => ({
        id: el.dataset.excerpt,
        sender: el.querySelector('.msg--them') ? 'them' : 'you',
        text: el.querySelector('.msg__text').textContent,
      })),
      names: document.querySelector('[data-item="names"]').textContent,
      masks: document.querySelectorAll('.mask').length,
      primary: document.querySelectorAll('.btn--primary').length,
    }));
    same(shown.primary, 0, 'primary buttons on the consent screen');
    check(shown.names.includes('You') && shown.names.includes('Them') && !shown.names.includes(expected.them), `the names shown as sent are not "You" and "Them": ${shown.names}`);
    same(backend.length, 1, 'requests to the backend while the consent screen is open');

    // ---- agree: exactly one POST, and its body is the preview
    await page.locator('[data-agree]').click();
    await state('done');
    same(posts().length, 1, 'POSTs after agreeing once');
    const [, path, body] = posts()[0];
    same(path, '/v1/narrative', 'where the request went');
    check(body === expected.requestJson, 'the POST body is not byte for byte the request the core builds for this chat');
    const sent = JSON.parse(body);
    same(Object.keys(sent).sort(), ['excerpts', 'lang', 'names', 'stats', 'v'], 'the keys of what was sent');
    same(sent.names, { you: 'You', them: 'Them' }, 'the names that were sent');
    same(sent.stats, shown.stats, 'the numbers sent vs the numbers shown');
    same(sent.excerpts.map(({ id, sender, text }) => ({ id, sender, text })), shown.excerpts, 'the messages sent vs the messages shown');
    check(!body.includes(expected.them) || shown.excerpts.some((e) => e.text.includes(expected.them)), 'a real name was sent outside the previewed messages');
    same(others().length, 1, 'requests besides the POST after agreeing');

    // ---- the report: checked text, sources on request
    await fits('written report');
    check((await page.locator('.prose__section').count()) >= 2, 'the written report has fewer than two sections');
    same(await page.locator('[data-withheld]').count(), 0, 'paragraphs withheld from a truthful narrator');
    await page.locator('.para details.rests summary').first().click();
    check((await page.locator('.para details.rests[open] .claim, .para details.rests[open] .msg').count()) > 0, 'a paragraph did not show what it rests on');

    // ---- the agreement and the checked report are on the device, and only there
    const kept = await page.evaluate(storeCounts);
    same([kept.consents, kept.narratives], [1, 1], 'agreements and written reports stored on the device');
    same(await page.evaluate(() => [localStorage.length, sessionStorage.length, document.cookie.length]), [0, 0, 0], 'localStorage, sessionStorage, cookies');

    // ---- reload: the stored report is shown, the backend is not asked
    const beforeReload = backend.length;
    await page.reload();
    await state('done');
    same(backend.length, beforeReload, 'requests to the backend on re-reading a stored report');

    // ---- faulty narrators: what cannot be checked is withheld, and each try is one POST
    for (const [mode, reason] of [['wrong-number', 'stat-wrong'], ['invented-quote', 'quote-not-found'], ['swapped-speaker', 'quote-wrong-speaker']]) {
      dev.setMode(mode);
      const before = posts().length;
      await agreeAgain();
      await page.locator('[data-withheld]').waitFor({ timeout: 60_000 }).catch(() => {
        throw new Failure(`mode ${mode}: nothing was withheld`);
      });
      same(posts().length, before + 1, `POSTs for one more report (${mode})`);
      check((await page.locator(`[data-reason="${reason}"]`).count()) === 1, `mode ${mode}: the reason "${reason}" is not listed`);
      check(posts().at(-1)[2] === expected.requestJson, `mode ${mode}: the second request differs from the one agreed to`);
    }

    dev.setMode('malformed');
    let before = posts().length;
    await agreeAgain();
    await page.locator('[data-error="unreadable"]').waitFor({ timeout: 60_000 }).catch(() => {
      throw new Failure('mode malformed: the answer cut in half did not give the "could not be read" error');
    });
    same(posts().length, before + 1, 'POSTs for the malformed answer');
    same(await page.locator('.prose').count(), 0, 'text shown from an answer that could not be checked');

    // "Try again" with the agreement still in place sends the same text once more.
    dev.setMode('all-wrong');
    before = posts().length;
    await page.locator('[data-narrative] button.btn:not(.btn--quiet)').click();
    await page.locator('[data-error="nothing_left"]').waitFor({ timeout: 60_000 });
    same(posts().length, before + 1, 'POSTs for "try again"');
    check(posts().at(-1)[2] === expected.requestJson, '"try again" sent something other than what was agreed to');

    dev.setMode('refused');
    await page.locator('[data-narrative] button.btn:not(.btn--quiet)').click();
    await page.locator('[data-error="refused"]').waitFor({ timeout: 60_000 });
    same(await page.locator('[data-narrative] button.btn:not(.btn--quiet)').count(), 0, 'retry buttons after the AI declined');

    // The report written before is still there to read.
    await page.locator('[data-narrative] button.btn--quiet').click();
    await state('done');

    // ---- delete the report; the service is down; then back
    dev.setMode('down');
    await page.locator('.answer button').click();
    await page.locator('dialog[open] .btn--danger').click();
    await state('down');
    same(await page.locator('a.btn--primary').count(), 0, 'a "write my report" button while the service is down');
    dev.setMode('ok');
    await page.locator('[data-narrative] button.btn').click();
    await state('ready');

    // ---- take the agreement back in settings
    await page.goto(app.url + '#/settings');
    await page.locator('[data-consent-chat] button').click();
    await page.locator('dialog[open] .btn--danger').click();
    await page.locator('section[aria-labelledby="settings-narr"] .banner--good').waitFor();
    same(await page.locator('[data-consent-chat]').count(), 0, 'agreements listed after taking it back');
    const after = await page.evaluate(storeCounts);
    same([after.consents, after.narratives], [0, 0], 'agreements and written reports left after taking back and deleting');

    // ---- the browser itself refuses any other origin, with the backend allowed
    const refused = await page.evaluate(
      (url) =>
        new Promise((resolve) => {
          document.addEventListener('securitypolicyviolation', (event) => resolve(event.effectiveDirective));
          fetch(url).then(() => resolve('sent'), () => undefined);
          setTimeout(() => resolve('no policy'), 3000);
        }),
      BLOCKED_PROBE + 'collect',
    );
    same(refused, 'connect-src', 'what the content security policy said to a request to another origin');
    const policy = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
    check(policy.includes(`connect-src 'self' ${dev.origin};`), `the page's policy does not name exactly the backend: ${policy}`);

    same(foreign, [], 'requests to any origin other than the app and its backend, or that send data to the app\'s own');
    check(backend.every(([method, path]) => (method === 'POST' && path === '/v1/narrative') || (method === 'GET' && path === '/v1/health') || method === 'OPTIONS'), `an unexpected request reached the backend: ${JSON.stringify(backend.map(([m, p]) => `${m} ${p}`))}`);
    check(backend.every(([method, , data]) => method === 'POST' || data === null), 'a request other than the POST carried a body');
    same(errors, [], 'console errors');
    return { posts: posts().length, health: others().length };
  } finally {
    await context.close();
  }
}
