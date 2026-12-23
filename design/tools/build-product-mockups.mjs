// Builds the section-4 mockups (start, guides, choosing a chat, updating one, history, settings) in
// design/mockups/. Every word of interface comes from docs/PRODUCT.md by key.
//   node design/tools/build-product-mockups.mjs
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { backBar, copy, esc, fmt, icon, out, page, topbar, wordmark } from './mockup-lib.mjs';
import { replies } from './reply-samples.mjs';

const LOCALE = { en: 'en-GB', es: 'es', ja: 'ja' };
const APPS = { whatsapp: 'WhatsApp', line: 'LINE', instagram: 'Instagram', telegram: 'Telegram' };
const NAMES = { en: ['Leo', 'Priya', 'Tomás', 'Grandma'], es: ['Leo', 'Lucía', 'Tomás', 'Abuela'], ja: ['はると', 'みお', 'たける', 'おばあちゃん'] };

function tools(lang) {
  const w = copy[lang], f = fmt({ locale: LOCALE[lang] }), s = replies[lang];
  const t = (key, holes = {}) => {
    if (!(key in w)) throw new Error(`no copy for ${key}`);
    return esc(w[key]).replace(/\{([a-z]+)\}/g, (hole, name) => { if (!(name in holes)) throw new Error(`${key}: ${hole} not filled`); return esc(holes[name]); });
  };
  return { lang, w, f, s, t, names: NAMES[lang], sp: lang === 'ja' ? '' : ' ' };
}
const wrap = (x, title, body, { back = true, ...opts } = {}) => page(x.lang, title, `${back ? backBar({ back: x.w['common.back'] }) : topbar(wordmark)}
  <main class="page">
    <div class="stack" style="--gap: var(--space-5)">
      ${body}
    </div>
  </main>${opts.after ?? ''}`, opts);
const head = (title, lead = '') => `<div class="page-head"><h1>${title}</h1>${lead ? `<p class="muted">${lead}</p>` : ''}</div>`;
const door = (x, ic, key, meta, off = false) => off
  ? `<div class="door" aria-disabled="true">${icon(ic)}<span><span class="door__title">${x.t(key)}</span><span class="door__meta">${x.t(meta)}</span></span></div>`
  : `<a class="door" href="#">${icon(ic)}<span><span class="door__title">${x.t(key)}</span><span class="door__meta">${x.t(meta)}</span></span>${icon('chevron')}</a>`;
const picker = (x) => `<label class="picker">${icon('file')}<span class="picker__title">${x.t('import.pick')}</span><span class="picker__meta">${x.t('import.pick.meta')}</span><input type="file"></label><p class="inline-note">${icon('lock')}<span>${x.t('import.private')}</span></p>`;
const row = ({ lead, title, meta, trail = '', danger = false, wrapped = false, href = '#' }) => `<li><a class="row${danger ? ' row--danger' : ''}" href="${href}">${lead ? `<span class="row__lead" aria-hidden="true">${lead}</span>` : ''}<span class="row__body"><span class="row__title${wrapped ? ' row__title--wrap' : ''}">${title}</span>${meta ? `<span class="row__meta">${meta}</span>` : ''}</span><span class="row__trail">${trail || icon('chevron')}</span></a></li>`;
const plainRow = (title, meta, button = '') => `<li><div class="row"><span class="row__body"><span class="row__title${button ? '' : ' row__title--wrap'}">${title}</span>${meta ? `<span class="row__meta">${meta}</span>` : ''}</span>${button ? `<button class="btn btn--small" type="button">${button}</button>` : ''}</div></li>`;
const section = (title, body) => `<section class="stack stack--tight"><h2 class="label">${title}</h2>${body}</section>`;
const dialog = (title, body, first, second) => ({
  after: `\n  <dialog class="dialog" aria-labelledby="d"><h2 class="dialog__title" id="d">${title}</h2><div class="dialog__body stack stack--tight">${body}</div><div class="dialog__actions">${first}${second}</div></dialog>`,
  script: '<script>document.querySelector("dialog").showModal();</script>\n',
});

function guide(x, app, device) {
  const { t, w } = x, where = Object.keys(w).some((k) => k.startsWith(`guide.${app}.${device}.`)) ? device : device === 'computer' || app === 'telegram' ? 'computer' : 'phone';
  const steps = Object.keys(w).filter((k) => new RegExp(`^guide\\.${app}\\.${where}\\.\\d$`).test(k));
  const seg = app === 'whatsapp' ? `<fieldset class="seg"><legend class="visually-hidden">${t('guide.device')}</legend>${['ios', 'android'].map((d) => `<label class="seg__option"><input type="radio" name="d"${d === device ? ' checked' : ''}><span>${t(`guide.${d}`)}</span></label>`).join('')}</fieldset>` : '';
  return wrap(x, w['guide.title'].replace('{app}', APPS[app]), `${head(t('guide.title', { app: APPS[app] }))}
      ${seg}
      <ol class="guide">${steps.map((k) => `<li><span>${t(k)}</span></li>`).join('')}</ol>
      <p class="small muted">${t('guide.moved')}</p>
      <section class="card card--sunk"><h2 class="card__title">${t('guide.trouble')}</h2><p>${t(`guide.${app}.trouble`)}</p></section>
      <h2>${t('guide.then')}</h2>
      ${picker(x)}`);
}

const screens = {
  start: (x, v) => {
    const off = v === 'offline';
    const reply = door(x, 'reply', 'start.reply', off ? 'start.reply.offline' : 'start.reply.meta', off);
    const chat = door(x, 'file', 'start.chat', 'start.chat.meta'), sample = door(x, 'overview', 'start.sample', 'start.sample.meta');
    return wrap(x, x.w['start.title'], `<h1>${x.t('start.title')}</h1><div class="doors">${(off ? [chat, sample, reply] : [chat, reply, sample]).join('')}</div>`, { back: false });
  },
  import: (x) => wrap(x, x.w['import.title'], `${head(x.t('import.title'), x.t('import.lead'))}${picker(x)}
      <button class="btn btn--block" type="button">${icon('paste')}${x.t('import.paste.open')}</button>
      ${section(x.t('import.how.title'), `<ul class="list">${Object.entries(APPS).map(([k, name]) => row({ title: name, href: `guide-${k}.${x.lang}.html` })).join('')}</ul>`)}`),
  guide: (x, v) => guide(x, v, v === 'telegram' ? 'computer' : 'ios'),
  pick: (x) => wrap(x, x.w['pick.title'], `${head(x.t('pick.title'), x.t('pick.lead', { n: 23 }))}
      <div class="field"><label class="field__label" for="q">${x.t('pick.search')}</label><input class="field__input" id="q" type="search"></div>
      <ul class="list">${x.names.map((n, i) => row({ lead: esc([...n][0]), title: esc(n), meta: x.t('pick.meta', { n: x.f.n([4821, 1203, 310, 96][i]), date: x.f.date(['2026-02-27', '2026-02-20', '2025-11-02', '2025-12-25'][i]) }) })).join('')}</ul>
      <p class="small muted">${x.t('pick.groups', { n: 6 })}</p>`),
  merge: (x) => wrap(x, x.w['merge.title'], `${head(x.t('merge.title'), x.t('merge.body', { name: x.names[0] }))}
      <p class="num">${x.t('merge.count', { n: x.f.n(212), m: x.f.n(4821) })}</p>
      <button class="btn btn--primary btn--block" type="button">${x.t('merge.update')}</button>
      <button class="btn btn--block" type="button">${x.t('merge.keep')}</button>
      <button class="btn btn--quiet btn--block" type="button">${x.t('common.cancel')}</button>`),
  history: (x, v) => {
    const { t, f, s } = x, day = (iso) => f.date(iso);
    if (v === 'empty') return wrap(x, x.w['history.title'], `${head(t('history.title'))}<div class="empty">${icon('history')}<h2 class="card__title">${t('history.empty.title')}</h2><p class="muted">${t('history.empty.body')}</p></div>`);
    const items = [
      { title: esc(s.incoming), meta: t('history.reply.meta', { date: day('2026-03-02'), name: s.them, vibe: x.w['reply.vibe.usual'] }), lead: icon('reply') },
      { title: { en: 'You write more. Leo answers faster.', es: 'Tú escribes más. Leo responde antes.', ja: 'よく書くのはあなた、返事が早いのははると' }[x.lang], meta: t('history.report.meta', { date: day('2026-03-01'), name: s.them }), lead: icon('overview') },
      { title: { en: 'so are you coming to the thing on saturday or', es: 'entonces ¿vienes a lo del sábado o qué?', ja: 'で、土曜のやつ来る？' }[x.lang], meta: t('history.reply.meta', { date: day('2026-02-24'), name: x.w['history.nochat'], vibe: x.w['reply.vibe.direct'] }), lead: icon('reply') },
    ];
    return wrap(x, x.w['history.title'], `${head(t('history.title'), t('history.lead'))}
      <div class="field"><label class="field__label" for="h">${t('history.filter')}</label><div class="select"><select class="field__input" id="h"><option>${t('history.all')}</option><option>${esc(s.them)}</option><option>${t('history.nochat')}</option></select>${icon('chevron')}</div></div>
      <ul class="list">${items.map((i) => row({ ...i, wrapped: true })).join('')}</ul>
      <button class="btn btn--block" type="button">${icon('trash')}${t('history.clear')}</button>`);
  },
  settings: (x, v) => {
    const { t, f, s } = x, w = x.w;
    const opts = v === 'copy'
      ? dialog(t('data.copy.title'), `<p>${t('data.copy.body')}</p><p>${t('data.copy.back')}</p>`, `<button class="btn btn--block" type="button" autofocus>${t('common.cancel')}</button>`, `<button class="btn btn--block" type="button">${icon('download')}${t('data.copy.yes')}</button>`)
      : v === 'delete' ? dialog(t('settings.delete.title'), `<p>${t('settings.delete.body')}</p>`, `<button class="btn btn--block" type="button" autofocus>${t('settings.delete.no')}</button>`, `<button class="btn btn--danger btn--block" type="button">${t('settings.delete.yes')}</button>`)
        : v === 'revoke' ? dialog(t('settings.consent.revoke.title'), `<p>${t('settings.consent.revoke.body')}</p>`, `<button class="btn btn--block" type="button" autofocus>${t('settings.consent.revoke.no')}</button>`, `<button class="btn btn--danger btn--block" type="button">${t('settings.consent.revoke.yes')}</button>`) : {};
    const promise = ['read', 'none', 'other', 'delete'].map((k, i) => `<li>${icon(['device', 'no-eye', 'person', 'trash'][i])}<span>${t(`promise.${k}`)}</span></li>`).join('');
    return wrap(x, w['settings.title'], `<h1>${t('settings.title')}</h1>
      ${section(t('settings.language'), `<fieldset class="seg"><legend class="visually-hidden">${t('settings.language')}</legend>${[['en', 'English'], ['es', 'Español'], ['ja', '日本語']].map(([c, n]) => `<label class="seg__option"><input type="radio" name="l"${c === x.lang ? ' checked' : ''}><span lang="${c}">${n}</span></label>`).join('')}</fieldset>`)}
      ${section(t('settings.data'), `<ul class="list"><li><div class="row"><span class="row__lead" aria-hidden="true">${icon('device')}</span><span class="row__body"><span class="row__title">${t('settings.stored', { n: 3 })}</span><span class="row__meta">${t('chats.local')}</span></span></div></li>${row({ lead: icon('history'), title: t('history.title'), meta: t('history.lead'), href: `history.${x.lang}.html` })}${row({ lead: icon('download'), title: t('data.copy'), meta: t('data.copy.meta') })}${row({ lead: icon('trash'), title: t('settings.delete'), meta: t('settings.delete.meta'), danger: true })}</ul>`)}
      ${section(t('settings.narr.title'), `<ul class="list">${plainRow(esc(s.them), t('settings.consent.on', { date: f.date('2026-03-01') }), t('settings.consent.revoke'))}</ul>`)}
      ${section(t('settings.reply.title'), `<ul class="list">${plainRow(esc(s.them), t('settings.reply.on', { date: f.date('2026-03-02') }), t('settings.reply.revoke'))}</ul>`)}
      ${section(t('settings.voice.title'), `<ul class="list">${plainRow(t('settings.voice.count', { n: 12 }), t('settings.voice.meta'))}</ul><button class="btn btn--small" type="button" style="align-self: flex-start">${t('settings.voice.clear')}</button>`)}
      <section class="card card--sunk"><h2 class="card__title">${t('promise.title')}</h2><ul class="facts">${promise}</ul></section>
      ${section(t('settings.about'), `<ul class="list">${row({ title: t('settings.privacy') })}${row({ title: t('settings.terms') })}${row({ title: t('settings.support') })}<li><div class="row"><span class="row__body"><span class="row__title">RUMU</span><span class="row__meta">${t('settings.age')}</span></span><span class="row__trail mono">${t('settings.version', { v: '1.0.0' })}</span></div></li></ul>`)}`, { back: false, nav: 'settings', ...opts });
  },
};

const variants = [['start'], ['start', 'offline'], ['import'], ['guide', 'whatsapp'], ['guide', 'line'], ['guide', 'instagram'], ['guide', 'telegram'], ['pick'], ['merge'], ['history'], ['history', 'empty'],
  ['settings'], ['settings', 'copy'], ['settings', 'delete'], ['settings', 'revoke']];
let written = 0;
for (const lang of ['en', 'es', 'ja']) {
  const x = tools(lang);
  for (const [name, v] of variants) {
    writeFileSync(join(out, `${name}${v ? `-${v}` : ''}.${lang}.html`), screens[name](x, v));
    written++;
  }
}
console.log(`${written} screens`);
