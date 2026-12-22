// What both mockup generators share: icons, the sample numbers, the words from PRODUCT.md, the
// page frame and the hand-drawn charts. Imported by build-mockups.mjs and build-report-mockups.mjs.
import { readFileSync, mkdirSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { parseCopy } from '../../app/scripts/copy-table.mjs';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const out = join(root, 'design', 'mockups');
mkdirSync(out, { recursive: true });

// ---------------------------------------------------------------- icons and brand, inlined
const icons = Object.fromEntries(
  readdirSync(join(root, 'design', 'icons')).map((f) => [
    f.replace('.svg', ''),
    readFileSync(join(root, 'design', 'icons', f), 'utf8').trim(),
  ]),
);
export const icon = (name) => icons[name];
export const wordmark = readFileSync(join(root, 'design', 'brand', 'wordmark.svg'), 'utf8')
  .replace(/<!--[\s\S]*?-->\s*/g, '')
  .replace('<svg ', '<svg class="topbar__mark" ')
  .trim();

// ---------------------------------------------------------------- the words, from the source of truth
const rows = parseCopy(readFileSync(join(root, 'docs', 'PRODUCT.md'), 'utf8'));
export const copy = Object.fromEntries(['en', 'es', 'ja'].map((lang) => [lang, Object.fromEntries(rows.map((r) => [r.key, r[lang]]))]));

// ---------------------------------------------------------------- sample numbers (the fictional chat)
export const stats = JSON.parse(readFileSync(join(root, 'reference', 'examples', 'sample_stats.json'), 'utf8'));
export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const fmt = (t) => ({
  n: (x) => new Intl.NumberFormat(t.locale).format(x),
  date: (iso) => new Intl.DateTimeFormat(t.locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso.slice(0, 10) + 'T00:00:00Z')),
  month: (ym) => new Intl.DateTimeFormat(t.locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(ym + '-01T00:00:00Z')),
  mon: (ym) => new Intl.DateTimeFormat(t.locale, { month: 'short', timeZone: 'UTC' }).format(new Date(ym + '-01T00:00:00Z')),
  hour: (h) => `${String(h).padStart(2, '0')}:00`,
});

// ---------------------------------------------------------------- charts, drawn by hand
// A bar with a round top (the pen) and a flat foot.
export function bar(x, y, w, h, cls, round = true) {
  if (h <= 0) return '';
  const r = round ? Math.min(w / 2, h) : 0;
  return `<path class="${cls}" d="M${x} ${y + h}V${y + r}a${r} ${r} 0 0 1 ${r}-${r}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}V${y + h}z"/>`;
}
export function niceMax(v) {
  const p = 10 ** Math.floor(Math.log10(v));
  return [1, 1.2, 1.6, 2, 3, 4, 5, 6, 8, 10].map((m) => m * p).find((m) => m >= v);
}
export function stacked({ a, b, labels, alt, id, tickEvery, maxBar = 14 }) {
  const W = 320, H = 172, left = 34, right = 2, top = 8, bottom = 22;
  const plotW = W - left - right, plotH = H - top - bottom;
  const max = niceMax(Math.max(...a.map((v, i) => v + b[i])));
  const step = plotW / a.length, bw = Math.max(3, Math.min(maxBar, step - 3));
  const y = (v) => top + plotH - (v / max) * plotH;
  let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="${id}"><title id="${id}">${esc(alt)}</title>`;
  for (const g of [0, max / 2, max]) {
    s += `<line class="grid" x1="${left}" x2="${W - right}" y1="${y(g)}" y2="${y(g)}"/>`;
    s += `<text class="axis" x="${left - 6}" y="${y(g) + 4}" text-anchor="end">${g >= 1000 ? +(g / 1000).toFixed(1) + 'k' : g}</text>`;
  }
  a.forEach((va, i) => {
    const x = +(left + i * step + (step - bw) / 2).toFixed(2);
    const ha = (va / max) * plotH, hb = (b[i] / max) * plotH, gap = hb > 0 && ha > 0 ? 1.5 : 0;
    s += bar(x, +(top + plotH - ha).toFixed(2), bw, +ha.toFixed(2), 'mark-a', hb <= 0);
    s += bar(x, +(top + plotH - ha - hb).toFixed(2), bw, +(hb - gap).toFixed(2), 'mark-b');
    if (i % tickEvery === 0) s += `<text class="axis" x="${(x + bw / 2).toFixed(2)}" y="${H - 6}" text-anchor="middle">${esc(labels[i])}</text>`;
  });
  return s + '</svg>';
}

// ---------------------------------------------------------------- page pieces
export function page(lang, title, body, { nav = -1, script = '' } = {}) {
  const w = copy[lang];
  const items = ['overview', 'chats', 'settings'].map((name, i) =>
    `<a class="nav__item" href="${name}.${lang}.html"${i === nav ? ' aria-current="page"' : ''}>${icon(name)}<span>${w[`nav.${name}`]}</span></a>`).join('\n      ');
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="light dark">
<title>${esc(title)} · RUMU mockup</title>
<link rel="stylesheet" href="../tokens.css">
<link rel="stylesheet" href="../base.css">
</head>
<body>
<div class="app${nav >= 0 ? ' app--with-nav' : ''}">
${body}
${nav >= 0 ? `  <nav class="nav" aria-label="${w['nav.label']}">
      ${items}
  </nav>\n` : ''}</div>
${script}</body>
</html>
`;
}
export const topbar = (inner) => `  <header class="topbar">${inner}</header>`;
export const backBar = ({ back }) => topbar(`<button class="icon-btn icon-btn--back" type="button" aria-label="${esc(back)}">${icon('chevron')}</button>`);

// ---------------------------------------------------------------- report charts (DESIGN-SYSTEM.md, "Report charts")
const FRAME = { W: 320, H: 172, left: 34, right: 2, top: 8, bottom: 22 };
const plot = () => ({ w: FRAME.W - FRAME.left - FRAME.right, h: FRAME.H - FRAME.top - FRAME.bottom });
const svgOpen = (id, alt) => `<svg class="chart" viewBox="0 0 ${FRAME.W} ${FRAME.H}" role="img" aria-labelledby="${id}"><title id="${id}">${esc(alt)}</title>`;
const r2 = (v) => +v.toFixed(2);
function gridlines(values, y, label) {
  return values.map((g) => `<line class="grid" x1="${FRAME.left}" x2="${FRAME.W - FRAME.right}" y1="${r2(y(g))}" y2="${r2(y(g))}"/><text class="axis" x="${FRAME.left - 6}" y="${r2(y(g) + 4)}" text-anchor="end">${label(g)}</text>`).join('');
}
const tick = (x, text) => `<text class="axis" x="${r2(x)}" y="${FRAME.H - 6}" text-anchor="middle">${esc(text)}</text>`;

// The share of two people per slot: every bar full height, the half line cut out of the bars.
export function shares({ a, b, labels, alt, id, tickEvery }) {
  const { w, h } = plot(), step = w / a.length, bw = Math.max(3, Math.min(14, step - 3));
  const y = (v) => FRAME.top + h - (v / 100) * h;
  let s = svgOpen(id, alt) + gridlines([0, 50, 100], y, (g) => `${g}%`);
  a.forEach((va, i) => {
    const x = r2(FRAME.left + i * step + (step - bw) / 2), ha = (va / (va + b[i])) * h, gap = b[i] && va ? 1.5 : 0;
    s += bar(x, r2(FRAME.top + h - ha), bw, r2(ha), 'mark-a', !b[i]) + bar(x, FRAME.top, bw, r2(h - ha - gap), 'mark-b');
    s += `<line class="half" x1="${x}" x2="${r2(x + bw)}" y1="${y(50)}" y2="${y(50)}"/>`;
    if (i % tickEvery === 0) s += tick(x + bw / 2, labels[i]);
  });
  return s + '</svg>';
}

// Two bars per slot, you on the left. With less than 12 units per slot the app draws `stacked` instead.
export function paired({ a, b, labels, alt, id, tickEvery }) {
  const { w, h } = plot(), step = w / a.length, bw = Math.max(3, Math.min(10, (step - 5) / 2));
  const max = niceMax(Math.max(...a, ...b)), y = (v) => FRAME.top + h - (v / max) * h;
  let s = svgOpen(id, alt) + gridlines([0, max / 2, max], y, String);
  a.forEach((va, i) => {
    const x = FRAME.left + i * step + (step - 2 * bw - 1.5) / 2;
    s += bar(r2(x), r2(y(va)), r2(bw), r2(FRAME.top + h - y(va)), 'mark-a') + bar(r2(x + bw + 1.5), r2(y(b[i])), r2(bw), r2(FRAME.top + h - y(b[i])), 'mark-b');
    if (i % tickEvery === 0) s += tick(x + bw, labels[i]);
  });
  return s + '</svg>';
}

// Two lines: yours solid with filled dots, theirs dashed with rings.
export function lines({ a, b, labels, alt, id, tickEvery }) {
  const { w, h } = plot(), step = w / a.length, max = niceMax(Math.max(...a, ...b, 2));
  const x = (i) => r2(FRAME.left + (i + 0.5) * step), y = (v) => r2(FRAME.top + h - (v / max) * h);
  const path = (v) => v.map((n, i) => `${i ? 'L' : 'M'}${x(i)} ${y(n)}`).join('');
  let s = svgOpen(id, alt) + gridlines([0, max / 2, max], y, String);
  s += `<path class="line-b" d="${path(b)}"/><path class="line-a" d="${path(a)}"/>`;
  if (step >= 12) s += b.map((n, i) => `<circle class="dot-b" cx="${x(i)}" cy="${y(n)}" r="3"/>`).join('') + a.map((n, i) => `<circle class="dot-a" cx="${x(i)}" cy="${y(n)}" r="3"/>`).join('');
  s += labels.map((l, i) => (i % tickEvery === 0 ? tick(x(i), l) : '')).join('');
  return s + '</svg>';
}
