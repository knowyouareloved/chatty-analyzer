// Accessibility of every screen and state (tour.mjs), in Chromium. Run by smoke.mjs.
//
//   - axe-core, all WCAG 2.2 A and AA rules and its best practices: nothing may be left, of any impact;
//   - text at 200%, and a window 320 px wide (WCAG reflow): nothing scrolls sideways, nothing
//     that can be pressed is cut off, and no control is under 24 px (WCAG 2.2 target size);
//   - the same measurements once more in a wide font (`wide`), because not every machine has ours;
//   - the whole way from the first screen to a copied draft by keyboard alone, with the focus
//     visible at every stop.
// axe cannot judge whether words make sense or how a screen reader sounds: that part is on the
// list in docs/ACCESSIBILITY.md for a person with a phone.

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tour } from './tour.mjs';

export class Failure extends Error {}
const AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

/** What sticks out: elements that can be pressed and reach past the window, or are too small. */
function misfits(large) {
  const over = document.documentElement.scrollWidth - document.documentElement.clientWidth;
  const out = over > 0 ? [`the page scrolls sideways by ${over}px`] : [];
  const root = document.querySelector('dialog[open]') ?? document;
  for (const el of root.querySelectorAll('a, button, input, select, textarea, summary')) {
    const target = el.matches('input') ? (el.closest('label') ?? el) : el;
    const box = target.getBoundingClientRect();
    if (box.width === 0 || getComputedStyle(target).visibility === 'hidden') continue;
    const name = (target.textContent || el.getAttribute('aria-label') || el.id || el.tagName).trim().slice(0, 40);
    // (The round area around a lone icon may reach a few pixels out; the icon itself does not.)
    if (box.left < -5 || box.right > innerWidth + 5) out.push(`"${name}" reaches past the window (${Math.round(box.left)} to ${Math.round(box.right)} of ${innerWidth})`);
    // Links inside a sentence are exempt (WCAG 2.5.8).
    if ((box.width < 24 || box.height < 24) && !el.closest('p, header nav, li > p')) out.push(`"${name}" is ${Math.round(box.width)}x${Math.round(box.height)}px`);
  }
  // Words squeezed into a column of letters, and titles cut off with dots.
  for (const el of root.querySelectorAll('h1, h2, h3, p, li, dt, dd, span, strong, button, a, label')) {
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(' ').trim();
    if (own.length < 6 || !el.checkVisibility() || el.closest('.visually-hidden, pre, table')) continue;
    const style = getComputedStyle(el);
    const box = el.getBoundingClientRect();
    if (style.display !== 'inline' && box.height > 3 * parseFloat(style.lineHeight) && box.width < 3.5 * parseFloat(style.fontSize)) out.push(`"${own.slice(0, 30)}" is squeezed to ${Math.round(box.width)}px`);
    // (The name of a chat may end in dots on a narrow screen; RUMU's own words may not.)
    if ((large || !/Maya|Leo/.test(own)) && style.textOverflow === 'ellipsis' && style.overflow === 'hidden' && el.scrollWidth > el.clientWidth + 1) out.push(`"${own.slice(0, 30)}" is cut off`);
    if (style.webkitLineClamp !== 'none' && el.scrollHeight > el.clientHeight + 2 && !el.matches('.row__title--message')) out.push(`"${own.slice(0, 30)}" is cut off after some lines`);
    if (/^[\d.,:%\s\u202f]+$/.test(own) && box.height > 1.6 * parseFloat(style.lineHeight)) out.push(`the number "${own}" is broken over two lines`);
    // In a sentence too: a number and its unit are one word.
    for (const node of el.childNodes) {
      if (node.nodeType !== 3) continue;
      for (const m of node.data.matchAll(/\d[\d.,]*[\s\u00a0\u202f]?(?:%|MB\b|min\b|hr?\b|分|時間)/g)) {
        const range = document.createRange();
        range.setStart(node, m.index);
        range.setEnd(node, m.index + m[0].length);
        const tops = [...range.getClientRects()].filter((r) => r.width > 0).map((r) => r.top);
        if (Math.max(...tops) - Math.min(...tops) > 4) out.push(`"${m[0]}" is broken over two lines`);
      }
    }
  }
  // A tile's number stays on one line with its unit, and inside the tile.
  for (const el of root.querySelectorAll('.stat__value')) {
    const range = document.createRange();
    range.selectNodeContents(el);
    const box = range.getBoundingClientRect();
    if (box.height > 1.6 * parseFloat(getComputedStyle(el).lineHeight)) out.push(`the number "${el.textContent}" and its unit are on two lines`);
    if (box.right > el.getBoundingClientRect().right + 1) out.push(`the number "${el.textContent}" sticks out of its tile (${Math.round(box.width)} of ${Math.round(el.getBoundingClientRect().width)}px, at ${getComputedStyle(el).fontSize})`);
  }
  // Two things to press that lie over one another, and words that stick out of their button.
  const pressed = [...root.querySelectorAll('.btn, .toggle')].filter((el) => el.checkVisibility());
  for (const el of pressed) if (el.scrollWidth > el.clientWidth + 2) out.push(`the words of "${el.textContent.trim().slice(0, 30)}" stick out of it`);
  pressed.forEach((el, i) => {
    const a = el.getBoundingClientRect();
    for (const other of pressed.slice(i + 1)) {
      const b = other.getBoundingClientRect();
      const fixed = (x) => x.closest('.nav, .update, [data-notice]');
      if (fixed(el) || fixed(other)) continue;
      if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2) out.push(`"${el.textContent.trim().slice(0, 20)}" lies over "${other.textContent.trim().slice(0, 20)}"`);
    }
  });
  return out;
}

/** How wide "11,3 % mensajes 208" is in DejaVu Sans Bold, in em: what a computer without any
 *  of our fonts may show instead of them (GitHub's machines do). */
const WIDE_EM = 11.9;

/** Show the page in a font that wide, whichever fonts this machine has: DejaVu Sans if it is
 *  there, and otherwise the missing width as space between the letters. */
function wideFont(em) {
  if (document.getElementById('wide-font')) return;
  const sample = '11,3 % mensajes 208';
  const pen = document.createElement('canvas').getContext('2d');
  pen.font = 'bold 100px "DejaVu Sans", Verdana, sans-serif';
  const missing = Math.max(0, (em - pen.measureText(sample).width / 100) / sample.length);
  const style = document.createElement('style');
  style.id = 'wide-font';
  style.textContent = `:root { --font-sans: "DejaVu Sans", Verdana, sans-serif !important; --font-ja: "DejaVu Sans", Verdana, "Noto Sans CJK JP", sans-serif !important; --font-mono: "DejaVu Sans Mono", monospace !important; }
    ${missing > 0.005 ? `* { letter-spacing: ${missing.toFixed(3)}em !important; }` : ''}`;
  document.head.append(style);
}

/** `wide`: only the measurements, in a wide font; the rules of axe do not depend on it. */
export async function runAccess(browser, { app, dev, lang = 'en', scheme = 'light', wide = false }) {
  const LOCALE = { en: 'en-GB', es: 'es-ES', ja: 'ja-JP' };
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: LOCALE[lang], colorScheme: scheme, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const page = await context.newPage();
  const found = [];
  let states = 0;
  try {
    await tour({
      page,
      app,
      dev,
      lang,
      visit: async (name) => {
        states++;
        if (wide) await page.evaluate(wideFont, WIDE_EM);
        else if (!(await page.evaluate(() => 'axe' in window))) await page.evaluate(AXE);
        const violations = wide ? [] : await page.evaluate(async (tags) => {
          const result = await window.axe.run(document.querySelector('dialog[open]') ?? document, { runOnly: tags, resultTypes: ['violations'] });
          return result.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
        }, TAGS);
        for (const violation of violations) found.push(`${name}: ${violation}`);
        // (A frame later, when what measures itself, like the charts, has measured again.)
        const settled = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        /** What does not fit. A busy browser can take a few frames more to lay a page out again: what
         *  is a fault is still there a moment later. */
        const unfit = async (large) => {
          let problems = [];
          for (let i = 0; i < 4; i++) {
            await settled();
            problems = await page.evaluate(misfits, large);
            if (problems.length === 0) break;
            await page.waitForTimeout(100);
          }
          return problems;
        };
        // The narrow window first: after the large text, a busy browser can still hold a few large
        // sizes for a moment, and they would be measured as if they were the page's own.
        await page.setViewportSize({ width: 320, height: 640 });
        for (const problem of await unfit(false)) found.push(`${name}, 320 px wide: ${problem}`);
        await page.setViewportSize({ width: 390, height: 844 });
        await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
        for (const problem of await unfit(true)) found.push(`${name}, text at 200%: ${problem}`);
        await page.evaluate(() => (document.documentElement.style.fontSize = ''));
        await settled();
      },
    });
  } finally {
    await context.close();
  }
  if (found.length > 0) throw new Failure(`${found.length} findings in ${states} states:\n           ${found.slice(0, 60).join('\n           ')}`);
  return { states };
}

/** From the first screen to a copied draft without a pointer. */
export async function runKeyboard(browser, { app, dev }) {
  dev.setMode('ok');
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-GB', serviceWorkers: 'block' });
  const page = await context.newPage();
  let stops = 0;
  /** Press Tab until the focus is on `selector`; every stop on the way must be visible. */
  async function tabTo(selector, most = 80) {
    for (let i = 0; i < most; i++) {
      await page.keyboard.press('Tab');
      stops++;
      const stop = await page.evaluate((wanted) => {
        const el = document.activeElement;
        if (!el || el === document.body) return { there: false, ring: true, name: 'the page itself' };
        // Radios and file inputs are laid invisibly over what one sees; the ring is drawn there.
        const seen = [el, el.nextElementSibling, el.parentElement].filter(Boolean);
        const ring = seen.some((x) => getComputedStyle(x).outlineStyle !== 'none' && parseFloat(getComputedStyle(x).outlineWidth) >= 2);
        const box = el.getBoundingClientRect();
        return { there: el.matches(wanted), ring, inView: box.bottom > 0 && box.top < innerHeight, name: (el.textContent || el.getAttribute('aria-label') || el.tagName).trim().slice(0, 40) };
      }, selector);
      if (!stop.ring) throw new Failure(`the focus on "${stop.name}" cannot be seen`);
      if (stop.there) {
        if (!stop.inView) throw new Failure(`"${stop.name}" has the focus outside the window`);
        return;
      }
    }
    throw new Failure(`${selector} cannot be reached with the Tab key`);
  }
  const at = (selector) => page.locator(selector).first().waitFor({ timeout: 60_000 });
  const heading = async (what) => {
    const ok = await page.waitForFunction(() => document.activeElement?.tagName === 'H1', null, { timeout: 10_000 }).then(() => true, () => false);
    if (!ok) throw new Failure(`on ${what} the focus is not on the heading`);
  };
  try {
    await page.goto(app.url);
    await at('input[name="age"]');
    await tabTo('input[name="age"]');
    await page.keyboard.press('Space');
    await tabTo('button[type="submit"]');
    await page.keyboard.press('Enter');
    await at('[data-door="sample"]');
    await heading('the start screen');
    await tabTo('[data-door="sample"]');
    await page.keyboard.press('Enter');
    await at('.stats');
    await tabTo('[data-part="reply"]');
    await page.keyboard.press('Enter');
    await at('[data-reply="ready"]');
    await heading('the reply screen');
    await tabTo('[data-chat]');
    await page.keyboard.press('Enter');
    await at('dialog[open]');
    await page.keyboard.press('Escape');
    if (!(await page.evaluate(() => document.activeElement?.matches('[data-chat]')))) throw new Failure('closing the sheet does not give the focus back');
    await tabTo('textarea');
    await page.keyboard.type('are you coming over tonight?');
    await tabTo('input[name="vibe"]');
    await page.keyboard.press('ArrowRight');
    await tabTo('form button[type="submit"]');
    await page.keyboard.press('Enter');
    await at('[data-preview]');
    await heading('the preview');
    await tabTo('input[role="switch"]');
    await page.keyboard.press('Space');
    await tabTo('[data-agree]');
    await page.keyboard.press('Enter');
    await at('[data-answer="done"]');
    await heading('the drafts');
    await tabTo('.draft summary');
    await page.keyboard.press('Enter');
    await at('.draft details[open]');
    await tabTo('.draft__actions .btn');
    await page.keyboard.press('Enter');
    await at('.draft [role="status"] p');
    await tabTo('.toggle');
    await page.keyboard.press('Space');
    await at('.toggle[aria-pressed="true"]');
    return { stops };
  } finally {
    await context.close();
  }
}
