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
// Text messages by weekday and person, Monday first, counted from the sample chat itself.
// Text only, as `rhythm.week.explain` says under the chart and as the app counts them: a photo
// or a call is not a text message (the kinds of reference/rumu_py/parse.py).
const NOT_TEXT = /omitted|<attached:|voice call|video call|group call|this message was deleted|you deleted this message|end-to-end encrypted/i;
const week = { a: Array(7).fill(0), b: Array(7).fill(0) };
for (const m of readFileSync(join(root, 'reference', 'examples', 'sample_chat.txt'), 'utf8').matchAll(/^\u200e?\[(\d\d)\/(\d\d)\/(\d{4}), [^\]]*\] ([^:]+): (.*)$/gm)) {
  if (NOT_TEXT.test(m[5])) continue;
  const day = (new Date(Date.UTC(+m[3], +m[2] - 1, +m[1])).getUTCDay() + 6) % 7;
  week[m[4] === ME ? 'a' : 'b'][day]++;
}
// The drawing must show the numbers its own sentence names: every text message, no other.
{
  const sum = (v) => v.reduce((n, x) => n + x, 0);
  const text = stats.totals.text.A + stats.totals.text.B;
  if (sum(week.a) + sum(week.b) !== text) throw new Error(`weekday chart counts ${sum(week.a) + sum(week.b)} messages, the stats have ${text} text messages`);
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
    const body = esc(text).replace(/\[(phone|email|link|handle)\]/g, '<span class="mask">[$1]</span>');
    return `<div class="msg${who === 'them' ? ' msg--them' : ''}"><p class="msg__meta"><span class="msg__who ${who}">${who === 'them' ? esc(s.them) : t('common.you')}</span><span>${extra || date}</span></p><p class="msg__text">${body}</p>${why ? `<p class="msg__why">${why}</p>` : ''}</div>`;
  };
  const sp = lang === 'ja' ? '' : ' '; // between two sentences
  return { lang, sp, w, s, f, t, raw, months, labels, col, names, range, legend, table, section, muted, msg };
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
        `<dl class="figures"><div><dt>${t('stat.streak')}</dt><dd>${T.longest_streak_days}<span class="stat__unit">${t('unit.days')}</span></dd><dd class="small muted">${t('streak.explain')}</dd></div><div><dt>${t('stat.silence')}</dt><dd>${T.longest_silence_days}<span class="stat__unit">${t('unit.days')}</span></dd><dd class="small muted">${t('silence.explain')}${x.sp}${t('silence.fact', { from: f.date(T.longest_silence[0]), to: f.date(T.longest_silence[1]) })}</dd></div><div><dt>${t('stat.days')}</dt><dd>${T.days_active}<span class="stat__unit">${t('unit.days')}</span></dd><dd class="small muted">${t('active.explain', { n: f.n(span) })}</dd></div></dl>`,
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

  // A chat of a few messages: every section keeps its title and says why there is no chart.
  'report-thin': (x) => {
    const { t } = x, thin = `<p><strong>${t('report.thin.title')}</strong></p>${x.muted(t('report.thin.body'))}`;
    return report(x, 2, [
      x.section('warmth', t('warmth.title'), [`<p><strong>${t('warmth.none.title')}</strong></p>`, x.muted(t('warmth.none.body')), x.muted(t('warmth.counts'))]),
      x.section('ledger', t('ledger.title'), [`<p>${t('ledger.none')}</p>`]),
      x.section('month', t('chart.month.title'), [thin]),
    ]);
  },

  // The whole page is the request: what, where, names, numbers, every message, then two equal buttons.
  consent: (x, v = '') => {
    const { t, s } = x, name = { name: s.them };
    const real = { a: x.lang === 'ja' ? 'みさき' : 'Maya Ortiz', b: x.lang === 'ja' ? 'はると' : 'Leo Brandt' };
    const plain = { a: 'You', b: 'Them' }; // the core sends these two words in every language
    const json = JSON.stringify({ totals: stats.totals, reply_median_min: stats.reply_median_min, monthly: { '2025-06': stats.monthly['2025-06'] } }, null, 2);
    return page(x.lang, x.w['consent.title'], `${backBar({ back: x.w['common.back'] })}
  <main class="page">
    <div class="stack" style="--gap: var(--space-6)">
      <div class="page-head"><h1>${t('consent.title')}</h1><p class="lead muted">${t('consent.lead')}</p></div>
      <ul class="facts">
        <li>${icon('send')}<span>${t('consent.where', { host: 'api.rumu.example' })}</span></li>
        <li>${icon('lock')}<span>${t('consent.keeps')}</span></li>
        <li>${icon('person')}<span>${t('consent.other', name)}</span></li>
      </ul>
      <fieldset class="choices stack" style="--gap: var(--space-3)">
        <legend class="label">${t('consent.names.title')}</legend>
        <label class="choice choice--wrap"><input type="radio" name="names" checked><span class="choice__body"><span class="choice__title">${t('consent.names.plain', plain)}</span></span></label>
        <label class="choice choice--wrap"><input type="radio" name="names"><span class="choice__body"><span class="choice__title">${t('consent.names.real')}</span><span class="choice__meta">${t('consent.names.real.meta', real)}</span></span></label>
        <p class="small muted">${t('consent.names.note')}</p>
      </fieldset>
      ${x.section('what', t('consent.list.title'), [
        `<ul class="facts facts--count"><li><span>${t('consent.item.lang', { lang: { en: 'English', es: 'Español', ja: '日本語' }[x.lang] })}</span></li><li><span>${t('consent.item.names', plain)}</span></li><li><span>${t('consent.item.stats')}</span><span class="small muted">${t('consent.item.stats.meta')}</span></li><li><span>${t('consent.item.excerpts', { n: s.excerpts.length })}</span></li></ul>`,
        `<details class="rests"${v === 'numbers' ? ' open' : ''}><summary>${t('consent.stats.show')}${icon('chevron')}</summary><pre class="raw" tabindex="0">${esc(json)}</pre></details>`,
      ])}
      ${x.section('msgs', t('consent.excerpts.title'), [
        x.muted(t('consent.excerpts.explain')),
        `<div class="stack">${[...s.excerpts].sort((p, q) => (p[1] < q[1] ? -1 : 1)).map(([who, iso, text, why]) => x.msg(who, iso, text, { time: true, why: t(`consent.why.${why}`) })).join('\n        ')}</div>`,
        `<p class="inline-note">${icon('no-eye')}<span>${t('consent.masked')}${x.sp}${t('consent.masked.miss')}</span></p>`,
      ])}
      <div class="stack" style="--gap: var(--space-3)">
        <p class="small muted">${t('consent.once')}${x.sp}${t('consent.remember')}</p>
        <div class="answer"><button class="btn" type="button">${t('consent.no')}</button><button class="btn" type="button">${t('consent.agree')}</button></div>
      </div>
    </div>
  </main>`);
  },

  // The written report's own screen in each of its states.
  written: (x, v) => {
    const { t, s, f, names } = x;
    const card = {
      offer: () => `<p class="lead">${t('narr.pitch')}</p><p class="inline-note">${icon('lock')}<span>${t('narr.pitch.first')}</span></p><a class="btn btn--primary btn--block" href="consent.${x.lang}.html">${t('narr.go')}</a>`,
      offline: () => `<p class="lead">${t('narr.pitch')}</p><div class="banner" role="status">${icon('info')}<p><strong class="banner__title">${t('narr.off.title')}</strong>${t('narr.off.offline')}</p></div><button class="btn btn--block" type="button">${t('narr.off.check')}</button>`,
      sending: () => `<div class="progress progress--busy" role="progressbar" aria-label="${t('narr.sending.title')}"></div><ol class="steps" aria-live="polite"><li data-state="done">${icon('check')}<span>${t('narr.sending.step.send')}</span></li><li data-state="current">${icon('dot')}<span>${t('narr.sending.step.write')}</span></li><li data-state="waiting">${icon('ring')}<span>${t('narr.sending.step.check')}</span></li></ol><p class="inline-note">${icon('device')}<span>${t('narr.sending.note')}</span></p><button class="btn btn--quiet btn--block" type="button">${t('narr.sending.stop')}</button>`,
      error: () => `<div class="banner banner--bad" role="alert">${icon('notice')}<p><strong class="banner__title">${t('narr.err.rate_limited.title')}</strong>${t('narr.err.rate_limited.body')}</p></div><p class="muted num">${t('narr.err.retry_in', { n: 4 })}</p><button class="btn btn--block" type="button" disabled>${t('narr.err.retry')}</button>`,
    }[v];
    if (card) return page(x.lang, x.w['narr.title'], `${backBar({ back: x.w['common.back'] })}
  <main class="page">
    <div class="stack" style="--gap: var(--space-5)">
      ${head(x, v === 'sending' ? t('narr.sending.title') : t('narr.title'))}
      ${card()}
    </div>
  </main>`);
    const T = stats.totals, june = stats.monthly['2025-06'].count, who = { you: t('common.you'), them: esc(s.them) }, month = f.month('2025-06');
    const claim = {
      days: () => [t('src.days'), T.days_active], silence: () => [t('src.silence'), `${T.longest_silence_days} ${t('unit.days')}`],
      'text.a': () => [t('src.text', { who: who.you }), f.n(T.text.A)], 'text.b': () => [t('src.text', { who: who.them }), f.n(T.text.B)],
      'starts.a': () => [t('src.starts', { who: who.you }), T.initiations.A], 'starts.b': () => [t('src.starts', { who: who.them }), T.initiations.B],
      'june.a': () => [t('src.month.text', { month, who: who.you }), june.A], 'june.b': () => [t('src.month.text', { month, who: who.them }), june.B],
    };
    const rests = (claims, open) => {
      const quotes = claims.filter(([k]) => k === 'q').map(([, i]) => s.excerpts[i]), numbers = claims.filter(([k]) => k !== 'q');
      return `<details class="rests"${open ? ' open' : ''}><summary>${t(open ? 'rests.hide' : 'rests.show')}${icon('chevron')}</summary><div class="rests__body">${numbers.length ? `<p class="label">${t('rests.stat')}</p>${numbers.map(([k]) => { const [label, value] = claim[k](); return `<p class="claim"><span class="claim__name">${label}</span><span class="claim__value">${value}</span></p>`; }).join('')}` : ''}${quotes.length ? `<p class="label">${t('rests.quote')}</p>${quotes.map(([w, iso, text]) => x.msg(w, iso, text)).join('')}` : ''}</div></details>`;
    };
    for (const [, , claims] of s.sections) for (const [k, value] of claims) if (k !== 'q' && !String(claim[k]()[1]).replace(/\D/g, '').startsWith(String(value))) throw new Error(`${x.lang}: ${k} is not ${value}`);
    return page(x.lang, s.headline, `${backBar({ back: x.w['common.back'] })}
  <main class="page">
    <div class="stack" style="--gap: var(--space-6)">
      <div class="page-head"><p class="mono muted">${t('narr.made', { date: f.date('2026-03-02') })}</p><h1>${esc(s.headline)}</h1></div>
      <div class="banner" role="status">${icon('info')}<div class="stack stack--tight"><p>${t('narr.done')}</p><p>${t('narr.withheld', { n: 2 })}</p><details class="rests"><summary>${t('narr.why')}${icon('chevron')}</summary><ul class="stack stack--tight"><li>${t('narr.reject.stat_wrong')}: 1</li><li>${t('narr.reject.quote_not_found')}: 1</li></ul></details></div></div>
      <div class="prose">
        ${s.sections.map(([id, text, claims], i) => `<section class="prose__section" aria-labelledby="n-${id}"><h2 class="label" id="n-${id}">${t(`narr.section.${id}`)}</h2><div class="para"><p>${esc(text)}</p>${claims.length ? rests(claims, i === 0 || id === 'balance') : `<p class="small muted">${t('rests.closing')}</p>`}</div></section>`).join('\n        ')}
      </div>
      <p class="small muted">${t('narr.limits')}</p>
      <div class="answer"><a class="btn" href="consent.${x.lang}.html">${t('narr.again')}</a><button class="btn btn--quiet" type="button">${t('narr.delete')}</button></div>
    </div>
  </main>`);
  },
};

// ---------------------------------------------------------------- write
const variants = [['report-balance'], ['report-rhythm'], ['report-warmth'], ['report-words'], ['report-thin'],
  ['consent'], ['consent', 'numbers'],
  ['written', 'offer'], ['written', 'offline'], ['written', 'sending'], ['written', 'error'], ['written']];
let count = 0;
for (const lang of ['en', 'es', 'ja']) {
  const x = tools(lang);
  for (const [name, v] of variants) {
    writeFileSync(join(out, `${name}${v ? `-${v}` : ''}.${lang}.html`), screens[name](x, v));
    count++;
  }
}
console.log(`${count} screens`);
