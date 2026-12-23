// The same page while its window changes, on the overview and every report screen. Run by smoke.mjs.
//
// The other checks open a page at one width and look. This one goes through phone, tablet and
// desktop widths and back without a reload, and compares every number with what stood there
// before: none may vanish, change, break apart or leave its place. Then it takes a picture of the
// whole page, which lays it out once more in one go: that once left the tiles empty in Chromium.

export class Failure extends Error {}

const WIDTHS = [1280, 900, 700, 390, 320, 768, 1440, 1280];
const PARTS = ['balance', 'rhythm', 'warmth', 'words'];

/** What is shown, and what is wrong with how it is shown. */
function look() {
  const plain = (text) => text.replace(/[\s\u2060\u2066-\u2069]+/g, ' ').trim();
  const out = [];
  // Everything a reader sees, without the charts' drawings: which ticks fit depends on the width.
  const words = [...document.querySelectorAll('main h1, main dl > div, main .card, main .stat')].map((el) => {
    const drawn = [...el.querySelectorAll('svg')].map((svg) => plain(svg.textContent)).filter(Boolean);
    let text = plain(el.innerText);
    for (const label of drawn) text = text.replace(label, '');
    return plain(text);
  });
  for (const el of document.querySelectorAll('.fit')) {
    const range = document.createRange();
    range.selectNodeContents(el);
    const box = range.getBoundingClientRect();
    const place = el.parentElement.getBoundingClientRect();
    const name = `"${plain(el.textContent)}"`;
    if (!el.checkVisibility() || box.width < 5 || box.height < 10) out.push(`${name} is not to be seen`);
    else if (box.height > 1.6 * parseFloat(getComputedStyle(el).lineHeight)) out.push(`${name} is on two lines`);
    else if (box.right > place.right + 1) out.push(`${name} sticks out by ${Math.round(box.right - place.right)}px`);
    if (parseFloat(getComputedStyle(el).fontSize) < 12) out.push(`${name} has shrunk to ${getComputedStyle(el).fontSize}`);
  }
  for (const el of document.querySelectorAll('main .stat, main .card, main .list, main .figures > div')) {
    if (el.getBoundingClientRect().height < 40) out.push(`an empty box (${el.className || el.dataset.figure})`);
  }
  const over = document.documentElement.scrollWidth - document.documentElement.clientWidth;
  if (over > 0) out.push(`the page scrolls sideways by ${over}px`);
  return { words, bars: document.querySelectorAll('svg.chart path, svg.chart circle').length > 0, numbers: document.querySelectorAll('.fit').length, out };
}

export async function runWidths(browser, { server, sample, me }) {
  const context = await browser.newContext({ viewport: { width: WIDTHS[0], height: 800 }, locale: 'en-GB', serviceWorkers: 'block' });
  const page = await context.newPage();
  const found = [];
  let looks = 0;
  try {
    await page.goto(server.url);
    await page.locator('input[name="age"]').check();
    await page.locator('button[type="submit"]').click();
    await page.locator('[data-door="chat"]').click();
    await page.locator('input[type="file"]').setInputFiles(sample);
    await page.locator('.choice', { hasText: me }).click({ timeout: 90_000 });
    await page.locator('button[type="submit"]').click();
    await page.locator('.stats').waitFor({ timeout: 60_000 });
    const chat = page.url();
    for (const screen of ['overview', ...PARTS]) {
      await page.setViewportSize({ width: WIDTHS[0], height: 800 });
      if (screen !== 'overview') {
        await page.goto(`${chat}/${screen}`);
        await page.locator('.report').waitFor();
      }
      await page.waitForTimeout(200);
      const first = await page.evaluate(look);
      if (screen === 'overview' && first.numbers < 9) throw new Failure(`only ${first.numbers} numbers on the overview`);
      if (screen === 'rhythm' && first.numbers < 5) throw new Failure(`only ${first.numbers} numbers on the rhythm screen`);
      const compare = async (where) => {
        let problems = [];
        // (A busy browser can take a few frames to lay out again; a fault is still there later.)
        for (let i = 0; i < 5; i++) {
          await page.waitForTimeout(120);
          const now = await page.evaluate(look);
          problems = [...now.out];
          now.words.forEach((text, k) => text !== first.words[k] && problems.push(`"${(first.words[k] ?? '').slice(0, 60)}" reads "${text.slice(0, 60)}"`));
          if (now.words.length !== first.words.length) problems.push(`${now.words.length} parts instead of ${first.words.length}`);
          if (now.bars !== first.bars) problems.push('a chart lost its drawing');
          if (problems.length === 0) break;
        }
        looks++;
        for (const problem of problems) found.push(`${screen}, ${where}: ${problem}`);
      };
      for (const [i, width] of WIDTHS.entries()) {
        await page.setViewportSize({ width, height: 800 });
        await compare(`${width} px${i > 0 ? ` after ${WIDTHS[i - 1]}` : ''}`);
      }
      await page.screenshot({ fullPage: true });
      await compare('after a picture of the whole page');
      if (screen === 'overview') await page.locator('.stats').waitFor();
      // (That picture can leave its marks: every screen starts afresh.)
      await page.goto('about:blank');
      await page.goto(chat);
      await page.locator('.stats').waitFor();
    }
  } finally {
    await context.close();
  }
  if (found.length > 0) throw new Failure(`${found.length} findings in ${looks} looks:\n           ${found.slice(0, 25).join('\n           ')}`);
  return { looks };
}
