// Builds the section-3 mockups (reply helper, stop coach, screenshot) in design/mockups/.
//   node design/tools/build-reply-mockups.mjs
// Every word of interface comes from docs/PRODUCT.md by key; the messages from reply-samples.mjs.
// The one count shown is what the core finds in the sample chat, so the sentence is true of it.
import '../../store/tools/load-ts.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { backBar, copy, esc, fmt, icon, out, page, root, topbar, wordmark } from './mockup-lib.mjs';
import { replies } from './reply-samples.mjs';

const LOCALE = { en: 'en-GB', es: 'es', ja: 'ja' };
const LANG = { en: 'English', es: 'Español', ja: '日本語' };

// ---------------------------------------------------------------- the count, from the real core
// What buildEvidence says about the sample chat with Maya as "you": how often Leo answered within a day.
const { parseChat, buildEvidence } = await import('../../core/src/index.ts');
const count = buildEvidence(parseChat(readFileSync(join(root, 'reference', 'examples', 'sample_chat.txt'), 'utf8')).messages, 'Maya Ortiz').find((e) => e.claim === 'answered-within-day');

// ---------------------------------------------------------------- per language
function tools(lang) {
  const w = copy[lang], s = replies[lang], f = fmt({ locale: LOCALE[lang] });
  const t = (key, holes = {}) => {
    if (!(key in w)) throw new Error(`no copy for ${key}`);
    return esc(w[key]).replace(/\{([a-z]+)\}/g, (hole, name) => { if (!(name in holes)) throw new Error(`${key}: ${hole} not filled`); return esc(holes[name]); });
  };
  const sp = lang === 'ja' ? '' : ' ';
  const list = (items) => new Intl.ListFormat(LOCALE[lang], { type: 'conjunction' }).format(items);
  const msg = (who, text, meta = '') => `<div class="msg${who === 'them' ? ' msg--them' : ''}"><p class="msg__meta"><span class="msg__who ${who}">${who === 'them' ? esc(s.them) : t('common.you')}</span>${meta ? `<span>${meta}</span>` : ''}</p><p class="msg__text">${esc(text)}</p></div>`;
  const [low, high] = [count.low, count.high].map((v) => Math.round(v * 100));
  const evidence = `<p>${t('reply.ev.answered_within_day', { name: s.them, n: f.n(count.n), of: f.n(count.of) })}</p>
        <p class="small muted">${low === high ? '' : t('reply.ev.range', { of: f.n(count.of), low, high }) + sp}${t('reply.ev.note')}</p>`;
  const moment = msg('them', s.moment.them, f.date(s.moment.iso)) + msg('you', s.moment.you, f.date(s.moment.iso));
  return { lang, w, s, f, t, sp, list, msg, evidence, moment };
}

const head = (x, title, lead = '') => `<div class="page-head"><h1>${title}</h1>${lead ? `<p class="muted">${lead}</p>` : ''}</div>`;
const plain = (x, title, body, opts) => page(x.lang, title, `${backBar({ back: x.w['common.back'] })}
  <main class="page">
    <div class="stack" style="--gap: var(--space-5)">
      ${body}
    </div>
  </main>`, opts);
const tab = (x, title, body, opts = {}) => page(x.lang, title, `${topbar(wordmark)}
  <main class="page">
    <div class="stack" style="--gap: var(--space-5)">
      ${body}
    </div>
  </main>${opts.after ?? ''}`, { nav: 'reply', ...opts });
const tones = (x, first, checked = 'usual') => `<fieldset class="tones"><legend class="field__label">${x.t('reply.vibe.label')}</legend>${[first, 'playful', 'warm', 'direct'].map((v) => `<label class="choice"><input type="radio" name="vibe"${v === checked || (checked === 'usual' && v === first) ? ' checked' : ''}><span class="choice__body"><span class="choice__title">${x.t(`reply.vibe.${v}`)}</span><span class="choice__meta">${x.t(`reply.vibe.${v}.meta`)}</span></span></label>`).join('')}</fieldset>`;
const chatRow = (x, none) => `<div class="field"><p class="field__label" id="chat-label">${x.t('reply.chat.label')}</p><ul class="list"><li><button class="row" type="button" aria-haspopup="dialog" aria-describedby="chat-label"><span class="row__lead" aria-hidden="true">${none ? icon('no-eye') : esc([...x.s.them][0])}</span><span class="row__body"><span class="row__title">${none ? x.t('reply.chat.none') : esc(x.s.them)}</span><span class="row__meta">${none ? x.t('reply.chat.none.meta') : x.t('reply.chat.meta', { n: x.f.n(6695) })}</span></span><span class="row__trail">${x.t('reply.chat.change')}${icon('chevron')}</span></button></li></ul></div>`;
const message = (x, text, none, note) => `<div class="field"><label class="field__label" for="m">${x.t('reply.message.label')}</label><textarea class="field__input field__input--message" id="m" rows="3" aria-describedby="m-hint">${esc(text)}</textarea><p class="field__hint" id="m-hint">${x.t('reply.message.hint')}</p><div class="links"><button class="quiet-link" type="button">${icon('image')}${x.t('reply.shot.open')}</button>${none ? '' : `<button class="quiet-link" type="button">${icon('pause')}${x.t('reply.quiet.open')}</button>`}${note ? '' : `<button class="quiet-link" type="button">${icon('plus')}${x.t('reply.note.open')}</button>`}</div></div>`;
const part = (x, title, body, { off = false, fixed = false, meta = '' } = {}) => `<section class="card part"${off ? ' data-off="true"' : ''}><div class="part__head"><h2 class="card__title">${title}</h2>${fixed ? '' : `<label class="switch"><span>${x.t(off ? 'reply.send.off' : 'reply.send.include')}</span><input type="checkbox" role="switch"${off ? '' : ' checked'}></label>`}</div>${off ? '' : `${meta ? `<p class="small muted">${meta}</p>` : ''}${body}`}</section>`;
const styleLines = (x) => {
  const { t, s, list } = x, k = s.style;
  return `<ul class="part__list">${[
    t('reply.style.length', { n: k.median, low: k.low, high: k.high }), t('reply.style.emoji', { n: k.emoji, list: k.emojis.join(' ') }),
    k.capitals === null ? t('reply.style.formality', { n: 4 }) : t('reply.style.capitals', { n: k.capitals }), t('reply.style.ending', { n: k.none }),
    t('reply.style.laugh', { n: k.laugh, word: k.word }), t('reply.style.phrase', { list: list(k.phrases) }), t('reply.style.lang', { list: k.lang }),
  ].map((l) => `<li>${l}</li>`).join('')}</ul>`;
};
const stop = (x, reason, { saw = '', serious = false, holes = {}, dos, extra = '' }) => {
  const { t } = x, k = `reply.stop.${reason}`;
  return plain(x, x.w[`${k}.title`], `<section class="card${serious ? ' card--warn' : ''}" aria-labelledby="stop-title">
        <p class="label card__label">${icon(serious ? 'notice' : 'pause')}<span>${t('reply.stop.label')}</span></p>
        <h1 class="card__title" id="stop-title" style="font-size: var(--text-xl); line-height: var(--leading-xl)">${t(`${k}.title`)}</h1>
        <p>${t(`${k}.body`, holes)}</p>
        ${saw}
        <h2 class="label">${t('reply.stop.do')}</h2>
        <ul class="advice">${dos.map((d) => `<li>${t(`${k}.do${d}`)}</li>`).join('')}</ul>
        ${extra}
      </section>
      <p class="inline-note">${icon('device')}<span>${t('reply.stop.device')}${x.sp}${t('reply.stop.wrong')}</span></p>
      <button class="btn btn--block" type="button">${t('reply.stop.back')}</button>`);
};

// A fictional screenshot, drawn: a bar with a face and a name (what one trims away), and two bubbles.
function fakeShot(x) {
  const lines = (text, n) => { const u = [...text], r = []; for (let i = 0; i < u.length; i += n) r.push(u.slice(i, i + n).join('')); return r; };
  const n = x.lang === 'ja' ? 13 : 24;
  const bubble = (y, text, me) => { const l = lines(text, n), h = 18 + l.length * 16, w = 186; return [`<rect x="${me ? 320 - w - 12 : 12}" y="${y}" width="${w}" height="${h}" rx="14" fill="${me ? '#cfd6ee' : '#ffffff'}"/>${l.map((s, i) => `<text x="${me ? 320 - w : 24}" y="${y + 21 + i * 16}" font-size="13" fill="#222">${esc(s)}</text>`).join('')}`, y + h + 10]; };
  let y = 110, body = '';
  for (const [who, text] of [...x.s.before, ['them', x.s.incoming]]) { const [b, next] = bubble(y, text, who === 'you'); body += b; y = next; }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="420" font-family="sans-serif"><rect width="320" height="420" fill="#eceae4"/><rect width="320" height="78" fill="#d8d5cb"/><circle cx="42" cy="46" r="18" fill="#b9845f"/><text x="72" y="51" font-size="16" font-weight="700" fill="#222">${esc(x.s.them)}</text><text x="270" y="18" font-size="11" fill="#555">21:47</text>${body}<rect y="372" width="320" height="48" fill="#d8d5cb"/><rect x="16" y="382" width="246" height="28" rx="14" fill="#fff"/></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

// ---------------------------------------------------------------- the screens
const screens = {
  reply: (x, v) => {
    const { t, s } = x, none = v === 'nochat';
    return tab(x, x.w['reply.title'], `${head(x, t('reply.title'), t('reply.lead'))}
      ${chatRow(x, none)}
      ${message(x, none ? '' : s.incoming, none, v === 'note')}
      ${v === 'note' ? `<div class="field"><label class="field__label" for="n">${t('reply.note.label')}</label><input class="field__input" id="n" value="${esc(s.note)}" aria-describedby="n-hint"><p class="field__hint" id="n-hint">${t('reply.note.hint')}</p></div>` : ''}
      ${tones(x, none ? 'plain' : 'usual')}
      <div class="stack stack--tight"><button class="btn btn--primary btn--block" type="button">${t('reply.go')}</button>${none ? '' : `<a class="btn btn--quiet btn--block" href="reply-preview.${x.lang}.html">${t('reply.see')}</a>`}</div>`);
  },
  'reply-chats': (x) => tab(x, x.w['reply.chat.title'], `${head(x, x.t('reply.title'), x.t('reply.lead'))}${chatRow(x)}${message(x, x.s.incoming)}`, {
    after: `\n  <dialog class="sheet" aria-labelledby="sheet-title"><h2 class="sheet__title" id="sheet-title">${x.t('reply.chat.title')}</h2><div class="sheet__body stack" style="--gap: var(--space-3)"><fieldset class="choices stack" style="--gap: var(--space-3)"><legend class="visually-hidden">${x.t('reply.chat.title')}</legend><label class="choice"><input type="radio" name="c" checked><span class="choice__body"><span class="choice__title">${esc(x.s.them)}</span><span class="choice__meta">${x.t('reply.chat.meta', { n: x.f.n(6695) })}</span></span></label><label class="choice choice--wrap"><input type="radio" name="c"><span class="choice__body"><span class="choice__title">${x.t('reply.chat.none')}</span><span class="choice__meta">${x.t('reply.chat.none.meta')}</span></span></label></fieldset></div></dialog>`,
    script: '<script>document.querySelector("dialog").showModal();</script>\n',
  }),
  'reply-stop': (x, v) => {
    const { t, s, f } = x;
    if (v === 'crisis') return stop(x, 'crisis', { serious: true, dos: [1, 2], extra: `<p class="small">${t('safety.crisis')}</p><p class="small">${t('safety.emergency')}</p>` });
    if (v === 'silence') return stop(x, 'silence', { dos: [1, 2], holes: { n: 3, days: 6 }, saw: `<p class="small muted">${t('reply.stop.silence.asof', { date: f.date('2026-03-01') })}</p>` });
    return stop(x, 'said_no', { dos: [1, 2, 3], saw: `<div class="stack stack--tight"><p class="label">${t('reply.stop.saw')}</p><p class="quoted">${t('reply.quote', { text: s.no.words })}<br><span class="small muted">${t('reply.stop.where.incoming')}</span></p></div>` });
  },
  // "It could be": the short page after the doubt. No reason is named, because RUMU does not know one.
  'reply-left': (x) => {
    const { t } = x;
    return plain(x, x.w['reply.doubt.left.title'], `<section class="card" aria-labelledby="left"><p class="label card__label">${icon('pause')}<span>${t('reply.stop.label')}</span></p><h1 class="card__title" id="left" style="font-size: var(--text-xl); line-height: var(--leading-xl)">${t('reply.doubt.left.title')}</h1><ul class="advice"><li>${t('reply.doubt.left.no')}</li><li>${t('reply.doubt.left.care')}</li></ul><p class="small">${t('safety.crisis')}</p></section>
      <button class="btn btn--block" type="button">${t('reply.stop.back')}</button>`);
  },
  'reply-preview': (x, v) => {
    const { t, s, f } = x;
    const doubt = v === 'doubt' ? `<section class="card" aria-labelledby="doubt"><h2 class="card__title" id="doubt">${t('reply.doubt.title')}</h2><p>${t('reply.doubt.body')}</p><div class="answer"><button class="btn" type="button">${t('reply.doubt.yes')}</button><button class="btn" type="button">${t('reply.doubt.no')}</button></div></section>` : '';
    return plain(x, x.w['reply.send.title'], `<div class="page-head"><h1>${t('reply.send.title')}</h1><p class="lead muted">${t('reply.send.lead')}</p></div>${doubt}
      <ul class="facts"><li>${icon('send')}<span>${t('consent.where', { host: 'api.rumu.example' })}</span></li><li>${icon('no-eye')}<span>${t('consent.keeps')}</span></li><li>${icon('person')}<span>${t('consent.other', { name: s.them })}</span></li></ul>
      ${part(x, t('reply.message.label'), x.msg('them', s.incoming), { fixed: true })}
      ${part(x, t('reply.send.note'), `<p>${esc(s.note)}</p>`)}
      ${part(x, t('reply.send.style'), styleLines(x), { meta: t('reply.send.style.meta', { n: f.n(6695) }) })}
      ${part(x, t('reply.send.moments'), `<div class="moment">${x.moment}<label class="switch"><span>${t('reply.send.moment', { date: f.date(s.moment.iso) })}</span><input type="checkbox" role="switch" checked></label></div>`, { meta: t('reply.send.moments.meta') })}
      ${part(x, t('reply.send.evidence'), x.evidence)}
      ${part(x, t('reply.send.slang'), '', { off: true })}
      <p class="small muted">${t('reply.send.settings', { lang: LANG[x.lang], vibe: x.w['reply.vibe.usual'], why: LANG[x.lang] })}</p>
      <details class="rests"><summary>${t('reply.send.raw')}${icon('chevron')}</summary></details>
      <p class="inline-note">${icon('no-eye')}<span>${t('consent.masked')}${x.sp}${t('consent.masked.miss')}</span></p>
      <label class="check"><input type="checkbox"><span><strong>${t('reply.send.remember')}</strong><br><span class="small muted">${t('reply.send.remember.meta', { n: 3 })}</span></span></label>
      <div class="stack" style="--gap: var(--space-3)"><p class="small muted">${t('reply.send.once')}</p><div class="answer"><button class="btn" type="button">${t('consent.no')}</button><button class="btn" type="button">${t('consent.agree')}</button></div></div>`);
  },
  'reply-wait': (x) => {
    const { t } = x;
    return plain(x, x.w['reply.wait.title'], `${head(x, t('reply.wait.title'))}
      <div class="progress progress--busy" role="progressbar" aria-label="${t('reply.wait.title')}"></div>
      <ol class="steps" aria-live="polite"><li data-state="done">${icon('check')}<span>${t('narr.sending.step.send')}</span></li><li data-state="current">${icon('dot')}<span>${t('narr.sending.step.write')}</span></li><li data-state="waiting">${icon('ring')}<span>${t('reply.wait.check')}</span></li></ol>
      <p class="small muted">${t('reply.wait.note')}</p>
      <button class="btn btn--quiet btn--block" type="button">${t('narr.sending.stop')}</button>`);
  },
  'reply-options': (x) => {
    const { t, s, f } = x;
    const basis = (b) => b.map(([kind, arg]) => ({
      incoming: () => `<p class="label">${t('reply.basis.incoming')}</p><p class="quoted">${t('reply.quote', { text: arg })}</p>`,
      note: () => `<p class="label">${t('reply.basis.note')}</p><p class="quoted">${esc(s.note)}</p>`,
      style: () => `<p class="label">${t('reply.basis.style')}</p><p>${t('reply.style.length', { n: s.style.median, low: s.style.low, high: s.style.high })}</p>`,
      evidence: () => `<p class="label">${t('reply.basis.evidence')}</p>${x.evidence}`,
      moment: () => `<p class="label">${t('reply.basis.moment', { date: f.date(s.moment.iso) })}</p>${x.moment}`,
    })[kind]()).join('');
    return plain(x, x.w['reply.options.title'], `${head(x, t('reply.options.title'), t('reply.options.lead'))}
      ${x.msg('them', s.incoming)}
      ${s.drafts.map(([text, why, b], i) => `<article class="card draft" aria-label="${i + 1}"><p class="draft__text">${esc(text)}</p><p class="draft__why">${esc(why)}</p><details class="rests"${i === 2 ? ' open' : ''}><summary>${t(i === 2 ? 'rests.hide' : 'rests.show')}${icon('chevron')}</summary><div class="rests__body">${basis(b)}</div></details><div class="draft__actions"><button class="btn btn--small" type="button">${icon(i === 0 ? 'check' : 'copy')}${t('reply.options.copy')}</button><button class="btn btn--small toggle" type="button" aria-pressed="${i === 0}">${t('reply.options.up')}</button><button class="btn btn--small toggle" type="button" aria-pressed="false">${t('reply.options.down')}</button></div>${i === 0 ? `<p class="small muted" role="status">${t('reply.options.copied')}</p>` : ''}</article>`).join('\n      ')}
      <p class="small muted">${t('reply.options.own')}</p>
      <section class="stack" style="--gap: var(--space-3)" aria-labelledby="again"><h2 class="card__title" id="again">${t('reply.options.again')}</h2><p class="small muted">${t('reply.options.again.meta')}</p>${tones(x, 'usual', 'playful')}<button class="btn btn--primary btn--block" type="button">${t('reply.options.again')}</button><a class="btn btn--block" href="reply.${x.lang}.html">${t('reply.options.new')}</a></section>
      <p class="small muted">${t('reply.went', { list: x.list([x.w['reply.went.message'], x.w['reply.went.note'], x.w['reply.went.style'], x.w['reply.went.moments.one'], x.w['reply.went.evidence']]) })}${x.sp}<a href="reply-preview.${x.lang}.html">${t('reply.options.sent.see')}</a></p>`);
  },
  'reply-local': (x) => {
    const { t, f, s } = x;
    return plain(x, x.w['reply.local.title'], `${head(x, t('reply.local.title'), t('reply.local.lead'))}
      <div class="banner" role="status">${icon('info')}<p><strong class="banner__title">${t('reply.off.title')}</strong>${t('reply.off.offline')}</p></div>
      ${x.msg('them', s.incoming)}
      <section class="card"><h2 class="card__title">${t('reply.local.moments')}</h2>${x.moment}</section>
      <section class="card"><h2 class="card__title">${t('reply.send.evidence')}</h2>${x.evidence}</section>
      <button class="btn btn--block" type="button">${t('narr.off.check')}</button>`);
  },
  'reply-shot': (x, v) => {
    const { t, s } = x;
    if (v === 'check') return plain(x, x.w['reply.shot.check.title'], `${head(x, t('reply.shot.check.title'), t('reply.shot.check.lead'))}
      ${[...s.before, ['them', s.incoming]].map(([who, text], i) => `<section class="card"><fieldset class="seg"><legend class="visually-hidden">${t('reply.shot.who')}</legend>${['them', 'you'].map((p) => `<label class="seg__option"><input type="radio" name="w${i}"${p === who ? ' checked' : ''}><span>${p === 'you' ? t('common.you') : esc(s.them)}</span></label>`).join('')}</fieldset><label class="visually-hidden" for="t${i}">${t('reply.shot.text', { n: i + 1 })}</label><textarea class="field__input field__input--message" id="t${i}" rows="2" style="min-height: 4.5rem">${esc(text)}</textarea><button class="quiet-link" type="button" aria-label="${t('reply.shot.remove', { n: i + 1 })}">${icon('trash')}${t('reply.before.clear')}</button></section>`).join('\n      ')}
      <p class="small muted">${t('reply.shot.last')}</p>
      <button class="btn btn--primary btn--block" type="button">${t('reply.shot.use')}</button>`);
    return plain(x, x.w['reply.shot.title'], `${head(x, t('reply.shot.title'), t('reply.shot.lead'))}
      <figure class="shot" style="--cut-top: 21; --cut-bottom: 13"><img src="${fakeShot(x)}" alt="${t('reply.shot.alt')}"><span class="shot__cut shot__cut--top"></span><span class="shot__cut shot__cut--bottom"></span></figure>
      <div class="stack stack--tight"><p class="small">${t('reply.shot.trim')}</p><label class="range">${t('reply.shot.trim.top')}<input type="range" min="0" max="60" value="21"></label><label class="range">${t('reply.shot.trim.bottom')}<input type="range" min="0" max="60" value="13"></label></div>
      <ul class="facts"><li>${icon('send')}<span>${t('reply.shot.where', { host: 'api.rumu.example' })}</span></li><li>${icon('person')}<span>${t('reply.shot.other')}</span></li><li>${icon('no-eye')}<span>${t('reply.shot.clean')}</span></li></ul>
      <p class="small muted">${t('reply.shot.paste')}</p>
      <div class="answer"><button class="btn" type="button">${t('reply.shot.change')}</button><button class="btn" type="button">${t('reply.shot.agree')}</button></div>`);
  },
};

const variants = [['reply'], ['reply', 'note'], ['reply', 'nochat'], ['reply-chats'], ['reply-stop'], ['reply-stop', 'silence'], ['reply-stop', 'crisis'],
  ['reply-preview'], ['reply-preview', 'doubt'], ['reply-left'], ['reply-wait'], ['reply-options'], ['reply-local'], ['reply-shot'], ['reply-shot', 'check']];
let written = 0;
for (const lang of ['en', 'es', 'ja']) {
  const x = tools(lang);
  for (const [name, v] of variants) {
    writeFileSync(join(out, `${name}${v ? `-${v}` : ''}.${lang}.html`), screens[name](x, v));
    written++;
  }
}
console.log(`${written} screens; answered within a day ${count.n}/${count.of}`);
