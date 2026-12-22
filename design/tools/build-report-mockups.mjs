// Builds the section-2 mockups (report screens, consent, written report) in design/mockups/.
//   node design/tools/build-report-mockups.mjs
// Every word of interface comes from docs/PRODUCT.md by key; sample messages from report-samples.mjs.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { backBar, copy, esc, fmt, icon, lines, out, page, paired, root, shares, stacked, stats } from './mockup-lib.mjs';
import { samples } from './report-samples.mjs';

const LOCALE = { en: 'en-GB', es: 'es', ja: 'ja' };
const ME = 'Maya Ortiz';
const total = (o) => (o.A ?? 0) + (o.B ?? 0);

// ---------------------------------------------------------------- numbers the stats file does not carry
// Messages by weekday and person, Monday first, counted from the sample chat itself.
const week = { a: Array(7).fill(0), b: Array(7).fill(0) };
for (const m of readFileSync(join(root, 'reference', 'examples', 'sample_chat.txt'), 'utf8').matchAll(/^\u200e?\[(\d\d)\/(\d\d)\/(\d{4}), [^\]]*\] ([^:]+): /gm)) {
  const day = (new Date(Date.UTC(+m[3], +m[2] - 1, +m[1])).getUTCDay() + 6) % 7;
  week[m[4] === ME ? 'a' : 'b'][day]++;
}
const DAY = 86400000;
const activeDays = Object.keys(stats.daily).sort();
const silences = activeDays.slice(1).map((d, i) => ({ from: activeDays[i], to: d, days: (Date.parse(d) - Date.parse(activeDays[i])) / DAY - 1 }))
  .filter((s) => s.days > 0).sort((x, y) => y.days - x.days || (x.from < y.from ? -1 : 1)).slice(0, 5);
const span = (Date.parse(stats.range[1].slice(0, 10)) - Date.parse(stats.range[0].slice(0, 10))) / DAY + 1;
const PHRASE_KEY = { 'baby / babe': 'baby', 'mi amor / amor': 'amor', 'guapa / guapo': 'guapa', 'proud of you': 'proud', 'miss you': 'miss', goodnight: 'goodnight', sorry: 'sorry', 'not that deep': 'deep', 'u hate me': 'hate', wya: 'wya', 'are you mad': 'mad', bruh: 'bruh', 'haha / lol': 'haha', jaja: 'jaja' };

// ---------------------------------------------------------------- per language helpers
function tools(lang) {
  const w = copy[lang], s = samples[lang], f = fmt({ locale: LOCALE[lang] });
  const t = (key, holes = {}) => {
    if (!(key in w)) throw new Error(`no copy for ${key}`);
    return esc(w[key]).replace(/\{([a-z]+)\}/g, (hole, name) => { if (!(name in holes)) throw new Error(`${key}: ${hole} not filled`); return esc(holes[name]); });
  };
  const raw = (key, holes) => t(key, holes).replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  const months = stats.months, labels = months.map((m) => f.mon(m));
  const col = (field) => ({ a: months.map((m) => stats.monthly[m][field].A ?? 0), b: months.map((m) => stats.monthly[m][field].B ?? 0) });
  const names = { name: s.them };
  const range = { from: f.month(months[0]), to: f.month(months.at(-1)) };
  const legend = (line = false) => `<ul class="legend" aria-hidden="true"><li class="legend__item"><span class="legend__key${line ? ' legend__key--line' : ''}"></span>${t('common.you')}</li><li class="legend__item"><span class="legend__key legend__key--b${line ? ' legend__key--line' : ''}"></span>${esc(s.them)}</li></ul>`;
  const table = (title, head, rows, { cols = ['a', 'b', 'total'], open = false } = {}) => `<details class="chart-table"${open ? ' open' : ''}><summary>${t(open ? 'chart.table.hide' : 'chart.table.show')}</summary><div class="chart-table__scroll"><table><caption class="visually-hidden">${title}</caption><thead><tr><th scope="col">${t(head)}</th>${cols.map((c) => `<th scope="col">${c === 'a' ? t('common.you') : c === 'b' ? esc(s.them) : c === 'total' ? t('chart.col.total') : t(c)}</th>`).join('')}</tr></thead><tbody>${rows.map(([h, ...cells]) => `<tr><th scope="row">${h}</th>${cells.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;
  const section = (id, title, parts, cls = '') => `<section class="card${cls}" aria-labelledby="${id}"><h2 class="card__title" id="${id}">${title}</h2>
        ${parts.filter(Boolean).join('\n        ')}</section>`;
  const muted = (html) => `<p class="small muted">${html}</p>`;
  const msg = (who, iso, text, { time = false, extra = '', why = '' } = {}) => {
    const date = f.date(iso) + (time ? ` ${iso.slice(11, 16)}` : '');
    const body = esc(text).replace(/\[(phone|email|link)\]/g, '<span class="mask">[$1]</span>');
    return `<div class="msg${who === 'them' ? ' msg--them' : ''}"><p class="msg__meta"><span class="msg__who ${who}">${who === 'them' ? esc(s.them) : t('common.you')}</span><span>${extra || date}</span></p><p class="msg__text">${body}</p>${why ? `<p class="msg__why">${why}</p>` : ''}</div>`;
  };
  return { lang, w, s, f, t, raw, months, labels, col, names, range, legend, table, section, muted, msg };
}

const head = (x, title) => `<div class="page-head"><p class="mono muted">${x.t('overview.heading', x.names)}</p><h1>${title}</h1></div>`;
const PAGER = ['balance', 'rhythm', 'warmth', 'words'];
function pager(x, at) {
  const link = (cls, name) => {
    const written = name === 'narrative';
    const label = written ? x.t('narr.title') : x.t(`report.${name}`);
    return cls === 'prev' ? `<a class="btn pager__prev" href="report-${name}.${x.lang}.html">${icon('chevron')}${label}</a>` : `<a class="btn pager__next" href="${written ? 'written-offer' : `report-${name}`}.${x.lang}.html">${label}${icon('chevron')}</a>`;
  };
  return `<nav class="pager" aria-label="${x.t('report.pager')}">${at > 0 ? link('prev', PAGER[at - 1]) : ''}${link('next', PAGER[at + 1] ?? 'narrative')}</nav>`;
}
const notice = (x) => `<a class="notice" href="overview.${x.lang}.html#safety-title">${icon('notice')}<span>${x.t('report.safety')}</span>${icon('chevron')}</a>`;
const report = (x, at, body) => page(x.lang, x.w[`report.${PAGER[at]}`], `${backBar({ back: x.w['common.back'] })}
  <main class="page page--wide">
    <div class="stack" style="--gap: var(--space-5)">
      ${head(x, x.t(`report.${PAGER[at]}`))}
      ${notice(x)}
      <div class="report">
      ${body.join('\n      ')}
      </div>
      ${pager(x, at)}
    </div>
  </main>`);

// ---------------------------------------------------------------- the screens
const screens = {
  'report-balance': (x) => {
    const { t, raw, f, col, months, labels, names, range } = x, count = col('count'), init = col('init');
    const T = stats.totals, pa = Math.round((T.text.A / total(T.text)) * 100);
    const share = count.a.map((v, i) => Math.round((v / (v + count.b[i])) * 100));
    const hi = share.indexOf(Math.max(...share)), lo = share.indexOf(Math.min(...share));
    const sh = { ...names, ...range, high: f.month(months[hi]), top: share[hi], low: f.month(months[lo]), bottom: share[lo] };
    const n = { ...names, ...range, n: months.length, a: init.a.filter((v, i) => v > init.b[i]).length, b: init.a.filter((v, i) => v < init.b[i]).length };
    return report(x, 0, [
      x.section('share', t('share.title'), [x.muted(t('share.explain')), `<p class="fact">${t('share.fact', { ...names, a: pa, b: 100 - pa })}</p>`, `<div class="stat__split" style="--a: ${pa}" aria-hidden="true"></div><div class="stat__legend"><span class="you">${t('common.you')} · ${f.n(T.text.A)}</span><span class="them">${esc(x.s.them)} · ${f.n(T.text.B)}</span></div>`, x.muted(t('report.textonly'))]),
      x.section('share-month', t('share.month.title'), [x.muted(t('share.month.explain')), x.legend(), shares({ ...count, labels, alt: raw('share.month.alt', sh), id: 'share-alt', tickEvery: 3 }), x.muted(t('share.month.caption', sh)), x.table(t('share.month.title'), 'chart.col.month', months.map((m, i) => [f.month(m), `${share[i]}%`, `${100 - share[i]}%`]), { cols: ['a', 'b'] })]),
      x.section('starts', t('starts.title'), [x.muted(t('starts.explain')), `<p class="fact">${t('starts.fact', { ...names, n: f.n(total(T.initiations)), a: f.n(T.initiations.A), b: f.n(T.initiations.B) })}</p>`, `<div class="stat__split" style="--a: ${Math.round((T.initiations.A / total(T.initiations)) * 100)}" aria-hidden="true"></div><div class="stat__legend"><span class="you">${t('common.you')} · ${T.initiations.A}</span><span class="them">${esc(x.s.them)} · ${T.initiations.B}</span></div>`]),
      x.section('starts-month', t('starts.month.title'), [x.muted(t('starts.month.explain')), x.legend(), paired({ ...init, labels, alt: raw('starts.month.alt', n), id: 'starts-alt', tickEvery: 3 }), x.muted(t('starts.month.caption', n)), x.table(t('starts.month.title'), 'chart.col.month', months.map((m, i) => [f.month(m), init.a[i], init.b[i], init.a[i] + init.b[i]]))]),
    ]);
  },

  'report-rhythm': (x) => {
    const { t, raw, f, col, months, labels, names, range } = x, count = col('count'), H = stats.hours, T = stats.totals;
    const peak = (a, b) => { const s = a.map((v, i) => v + b[i]); return s.indexOf(Math.max(...s)); };
    const ph = peak(H.A, H.B), pm = peak(count.a, count.b), pd = peak(week.a, week.b);
    const dayName = (i, style = 'long') => new Intl.DateTimeFormat(LOCALE[x.lang], { weekday: style, timeZone: 'UTC' }).format(new Date(Date.UTC(2024, 0, 1 + i)));
    const wk = { ...names, day: dayName(pd), n: f.n(week.a[pd] + week.b[pd]) }, mo = { ...names, ...range, month: f.month(months[pm]), n: f.n(count.a[pm] + count.b[pm]) }, hr = { ...names, hour: f.hour(ph) };
    const quiet = silences.map((s) => [`${f.date(s.from)}`, f.date(s.to), s.days]);
    return report(x, 1, [
      x.section('hour', t('chart.hour.title'), [x.legend(), stacked({ a: H.A, b: H.B, labels: H.A.map((_, h) => String(h).padStart(2, '0')), alt: raw('chart.hour.alt', hr), id: 'hour-alt', tickEvery: 6 }), x.muted(`${t('chart.hour.caption', hr)}`), x.muted(t('report.textonly')), x.table(t('chart.hour.title'), 'chart.col.hour', H.A.map((v, h) => [f.hour(h), v, H.B[h], v + H.B[h]]))]),
      x.section('week', t('rhythm.week.title'), [x.muted(t('rhythm.week.explain')), x.legend(), stacked({ ...week, labels: week.a.map((_, i) => dayName(i, 'short')), alt: raw('rhythm.week.alt', wk), id: 'week-alt', tickEvery: 1, maxBar: 24 }), x.muted(t('rhythm.week.caption', wk)), x.table(t('rhythm.week.title'), 'chart.col.day', week.a.map((v, i) => [dayName(i), f.n(v), f.n(week.b[i]), f.n(v + week.b[i])]))]),
      x.section('month', t('chart.month.title'), [x.legend(), stacked({ ...count, labels, alt: raw('chart.month.alt', mo), id: 'month-alt', tickEvery: 3 }), x.muted(t('chart.month.caption', mo)), x.muted(t('report.textonly')), x.table(t('chart.month.title'), 'chart.col.month', months.map((m, i) => [f.month(m), count.a[i], count.b[i], f.n(count.a[i] + count.b[i])]))]),
      x.section('quiet', t('quiet.title'), [
        `<dl class="figures"><div><dt>${t('stat.streak')}</dt><dd>${T.longest_streak_days}<span class="stat__unit">${t('unit.days')}</span></dd><dd class="small muted">${t('streak.explain')}</dd></div><div><dt>${t('stat.silence')}</dt><dd>${T.longest_silence_days}<span class="stat__unit">${t('unit.days')}</span></dd><dd class="small muted">${t('silence.explain')}${x.lang === 'ja' ? '' : ' '}${t('silence.fact', { from: f.date(T.longest_silence[0]), to: f.date(T.longest_silence[1]) })}</dd></div><div><dt>${t('stat.days')}</dt><dd>${T.days_active}<span class="stat__unit">${t('unit.days')}</span></dd><dd class="small muted">${t('active.explain', { n: f.n(span) })}</dd></div></dl>`,
        x.table(t('silence.list.title'), 'chart.col.from', quiet, { cols: ['chart.col.to', 'chart.col.days'], open: false }).replace(t('chart.table.show'), t('silence.list.title')),
      ]),
    ]);
  },

  'report-warmth': (x) => {
    const { t, raw, f, col, months, labels, names, range } = x, af = col('affection');
    const sum = af.a.map((v, i) => v + af.b[i]), pk = sum.indexOf(Math.max(...sum)), add = (v) => v.reduce((p, c) => p + c, 0);
    const wa = { ...names, ...range, a: add(af.a), b: add(af.b), month: f.month(months[pk]), n: sum[pk] };
    const rows = Object.entries(stats.lexicon).map(([label, c]) => ({ label: raw(`phrase.${PHRASE_KEY[label]}`), a: c.A ?? 0, b: c.B ?? 0 })).filter((r) => r.a + r.b).sort((p, q) => q.a + q.b - p.a - p.b);
    const max = Math.max(...rows.flatMap((r) => [r.a, r.b]));
    const barFor = (v, cls) => (v ? `<span class="ledger__bar${cls}" style="--v: ${((v / max) * 100).toFixed(1)}"></span>` : '');
    const ledger = rows.slice(0, 8).map((r) => `<li class="ledger__row"><span class="ledger__phrase">${esc(r.label)}${r.a && r.b ? '' : `<span class="ledger__only">${r.a ? t('ledger.only.you') : t('ledger.only.them', names)}</span>`}</span><span class="ledger__counts"><span class="you"><span class="visually-hidden">${t('common.you')} </span>${r.a}</span><span class="them"><span class="visually-hidden">${esc(x.s.them)} </span>${r.b}</span></span><span class="ledger__bars" aria-hidden="true">${barFor(r.a, '')}${barFor(r.b, ' ledger__bar--b')}</span></li>`).join('');
    return report(x, 2, [
      x.section('warmth', t('warmth.title'), [x.muted(t('warmth.explain')), `<p class="fact">${t('warmth.total', wa)}</p>`, x.legend(true), lines({ ...af, labels, alt: raw('warmth.alt', wa), id: 'warmth-alt', tickEvery: 3 }), x.muted(t('warmth.caption', wa)), x.table(t('warmth.title'), 'chart.col.month', months.map((m, i) => [f.month(m), af.a[i], af.b[i], sum[i]])), x.muted(t('warmth.counts')), x.muted(t('warmth.note'))]),
      x.section('ledger', t('ledger.title'), [x.muted(t('ledger.explain')), x.legend(), `<ul class="ledger">${ledger}</ul>`, rows.length > 8 ? `<button class="btn btn--small" type="button" aria-expanded="false">${t('ledger.more', { n: rows.length })}</button>` : '']),
    ]);
  },

  'report-words': (x) => {
    const { t, f, s } = x, K = stats.kinds;
    const pair = (a, b) => `<div class="pair"><div><h3 class="label you">${t('common.you')}</h3>${a}</div><div><h3 class="label them">${esc(s.them)}</h3>${b}</div></div>`;
    const ranks = (list, cls = '') => `<ol class="ranks${cls}">${list.map(([w, n]) => `<li class="rank"><span>${esc(w)}</span><span>${f.n(n)}<span class="visually-hidden"> ${t('chart.col.times')}</span></span></li>`).join('')}</ol>`;
    const top = (who, words) => words.map((w, i) => [w, stats.top_words[who][i][1]]);
    // A bare heart is a text symbol on many systems: ask for the emoji form (U+FE0F).
    const emoji = (who) => stats.top_emoji[who].map(([e, n]) => [`${e}\ufe0f`, n]);
    const longest = (who) => s.longest[who].map(([date, text]) => x.msg(who, date, text, { extra: t('longest.meta', { date: f.date(date), n: [...text].length }) })).join('\n        ');
    return report(x, 3, [
      x.section('words', t('words.title'), [x.muted(t(x.lang === 'ja' ? 'words.explain.ja' : 'words.explain')), pair(ranks(top('A', s.words.you)), ranks(top('B', s.words.them)))]),
      x.section('emoji', t('emoji.title'), [x.muted(t('emoji.explain')), pair(ranks(emoji('A'), ' ranks--emoji'), ranks(emoji('B'), ' ranks--emoji'))]),
      x.section('longest', t('longest.title'), [x.muted(t('longest.explain')), `<div class="stack">${longest('you')}
        ${longest('them')}</div>`]),
      x.section('calls', t('calls.title'), [`<p><strong>${t('calls.none.title')}</strong></p>`, x.muted(t('calls.none.body'))]),
    ]);
  },
};

// ---------------------------------------------------------------- write
const variants = [['report-balance'], ['report-rhythm'], ['report-warmth'], ['report-words']];
let count = 0;
for (const lang of ['en', 'es', 'ja']) {
  const x = tools(lang);
  for (const [name, v] of variants) {
    writeFileSync(join(out, `${name}${v ? `-${v}` : ''}.${lang}.html`), screens[name](x, v));
    count++;
  }
}
console.log(`${count} screens`);
