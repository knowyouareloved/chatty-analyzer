// Builds the static mockups in design/mockups/ from one description of each screen, so the
// three languages stay in step. The output is plain HTML that links only tokens.css and base.css.
// Usage: node design/tools/build-mockups.mjs
// The words here are copies of docs/PRODUCT.md section 6; PRODUCT.md is the source of truth.
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const out = join(root, 'design', 'mockups');
mkdirSync(out, { recursive: true });

// ---------------------------------------------------------------- icons and brand, inlined
const icons = Object.fromEntries(
  readdirSync(join(root, 'design', 'icons')).map((f) => [
    f.replace('.svg', ''),
    readFileSync(join(root, 'design', 'icons', f), 'utf8').trim(),
  ]),
);
const icon = (name) => icons[name];
const wordmark = readFileSync(join(root, 'design', 'brand', 'wordmark.svg'), 'utf8')
  .replace(/<!--[\s\S]*?-->\s*/g, '')
  .replace('<svg ', '<svg class="topbar__mark" ')
  .trim();

// ---------------------------------------------------------------- words
const T = {
  en: {
    locale: 'en-GB', you: 'You', me: 'Maya Ortiz', them: 'Leo Brandt', themShort: 'Leo',
    nav: ['Overview', 'Chats', 'Settings'], navLabel: 'Main', back: 'Back', cancel: 'Cancel', min: 'min', days: 'days',
    first: {
      headline: 'See what your chat actually says.',
      lead: 'RUMU reads a WhatsApp or LINE chat you export and gives you an honest read of it, numbers first. No account.',
      promise: 'What stays on this device',
      items: ['Your chat is read here, on this device. It is not uploaded.', 'No account, no analytics, no ads.', 'The other person never agreed to this. So their messages stay here too.', 'You can delete everything at any time, in Settings.'],
      check: 'I am 17 or older.', note: 'RUMU is for people aged 17 and over.', start: 'Start',
    },
    imp: {
      title: 'Add a chat', lead: 'Export a chat from WhatsApp or LINE, then choose the file here.',
      pick: 'Choose a file', meta: '.zip or .txt, from WhatsApp or LINE',
      priv: 'The file is read on this device. Nothing is uploaded.',
      paste: 'Paste the text instead', pasteLabel: 'Paste the exported chat', pasteHint: 'Paste the whole export, starting from the first line.', pasteGo: 'Read this chat',
      how: 'How to export a chat',
      steps: ['WhatsApp on iPhone: open the chat, tap the name, Export Chat, Without Media.', 'WhatsApp on Android: open the chat, ⋮, More, Export chat, Without media.', 'LINE: open the chat, ≡, Settings, Export chat history.', 'Save the file to your phone, then come back and choose it.'],
      errTitle: 'This does not look like a WhatsApp or LINE export.', errBody: 'Export the chat again without media and choose the .zip or .txt file.',
    },
    prog: {
      title: 'Reading your chat', steps: ['Opening the file', 'Reading the messages', 'Counting'],
      count: (n) => `${n} messages so far`, note: 'This happens on your device. Long chats take a few seconds.',
    },
    who: {
      title: 'Which one is you?', lead: 'So RUMU gets “you” and “them” the right way round.', count: (n) => `${n} messages`, go: 'See the numbers',
      dates: 'How are the dates written?', datesLead: 'This file does not make it clear, and the numbers depend on it.', dmy: 'Day first (31/12)', mdy: 'Month first (12/31)',
    },
    ov: {
      heading: (name) => `You and ${name}`,
      messages: 'messages', share: (a, name, b) => [`You ${a}%`, `${name} ${b}%`],
      daysWith: 'days with messages', streak: 'longest streak', silence: 'longest silence',
      replyYou: 'your typical reply time', replyThem: 'their typical reply time',
      starts: 'conversations started', record: (d) => `busiest day, ${d}`,
      month: 'Messages per month', monthCap: (m, n) => `Busiest month: ${m}, ${n} messages.`,
      hour: 'Time of day', hourCap: (h) => `Most messages around ${h}.`,
      foot: 'These are counts from the log, not a verdict.',
      emptyTitle: 'Nothing to show yet.', emptyBody: 'Add a chat to see its numbers.',
    },
    safe: {
      label: 'Read this first', title: 'Parts of this chat deserve to be taken seriously.',
      body: 'RUMU found messages that mention the topics below. It only matches words, so it can be wrong. It is not judging you or them.',
      flags: { substances: 'Alcohol and drugs', control: 'Control and checking up' },
      count: (n, a, b) => `${n} messages · <span class="nowrap">${a} – ${b}</span>`,
      emergency: 'If anyone is in danger right now, call your local emergency number.',
    },
    chats: {
      title: 'Chats', local: 'Stored on this device only.', meta: (n, a, b) => `${n} messages · <span class="nowrap">${a} – ${b}</span>`, add: 'Add a chat',
      emptyTitle: 'No chats yet.', emptyBody: 'Add one. It stays on this device.',
      others: [['Sam Okafor', 2310, '2026-01-04', '2026-11-30'], ['Inés Roldán', 846, '2026-08-19', '2026-12-02']],
    },
    set: {
      title: 'Settings', language: 'Language', data: 'Your data', stored: (n) => `${n} chats on this device`,
      del: 'Delete everything', delMeta: 'Removes every chat and every number from this device.',
      delTitle: 'Delete everything?', delBody: 'Every chat and every number RUMU worked out will be removed from this device. This cannot be undone.',
      delYes: 'Delete everything', delNo: 'Keep my chats', about: 'About', version: 'Version 0.1.0', age: 'For ages 17 and over',
    },
  },
  es: {
    locale: 'es', you: 'Tú', me: 'Maya Ortiz', them: 'Leo Brandt', themShort: 'Leo',
    nav: ['Resumen', 'Chats', 'Ajustes'], navLabel: 'Principal', back: 'Atrás', cancel: 'Cancelar', min: 'min', days: 'días',
    first: {
      headline: 'Mira lo que tu chat dice de verdad.',
      lead: 'RUMU lee un chat de WhatsApp o LINE que tú exportas y te lo cuenta con honestidad, con los números por delante. Sin cuenta.',
      promise: 'Lo que se queda en este dispositivo',
      items: ['Tu chat se lee aquí, en este dispositivo. No se sube a ningún sitio.', 'Sin cuenta, sin analíticas, sin anuncios.', 'La otra persona no dio permiso para esto. Por eso sus mensajes también se quedan aquí.', 'Puedes borrarlo todo cuando quieras, en Ajustes.'],
      check: 'Tengo 17 años o más.', note: 'RUMU es para personas de 17 años o más.', start: 'Empezar',
    },
    imp: {
      title: 'Añade un chat', lead: 'Exporta un chat desde WhatsApp o LINE y elige aquí el archivo.',
      pick: 'Elegir un archivo', meta: '.zip o .txt, de WhatsApp o LINE',
      priv: 'El archivo se lee en este dispositivo. No se sube nada.',
      paste: 'Pegar el texto', pasteLabel: 'Pega el chat exportado', pasteHint: 'Pega la exportación completa, desde la primera línea.', pasteGo: 'Leer este chat',
      how: 'Cómo exportar un chat',
      steps: ['WhatsApp en iPhone: abre el chat, toca el nombre, Exportar chat, Sin archivos.', 'WhatsApp en Android: abre el chat, ⋮, Más, Exportar chat, Sin archivos.', 'LINE: abre el chat, ≡, Ajustes, Exportar historial del chat.', 'Guarda el archivo en tu teléfono, vuelve aquí y elígelo.'],
      errTitle: 'Esto no parece una exportación de WhatsApp o LINE.', errBody: 'Vuelve a exportar el chat sin archivos y elige el .zip o el .txt.',
    },
    prog: {
      title: 'Leyendo tu chat', steps: ['Abriendo el archivo', 'Leyendo los mensajes', 'Haciendo las cuentas'],
      count: (n) => `${n} mensajes hasta ahora`, note: 'Todo pasa en tu dispositivo. Los chats largos tardan unos segundos.',
    },
    who: {
      title: '¿Cuál eres tú?', lead: 'Para que RUMU sepa quién eres tú y quién es la otra persona.', count: (n) => `${n} mensajes`, go: 'Ver los números',
      dates: '¿Cómo están escritas las fechas?', datesLead: 'El archivo no lo deja claro, y los números dependen de ello.', dmy: 'Día primero (31/12)', mdy: 'Mes primero (12/31)',
    },
    ov: {
      heading: (name) => `Tú y ${name}`,
      messages: 'mensajes', share: (a, name, b) => [`Tú ${a} %`, `${name} ${b} %`],
      daysWith: 'días con mensajes', streak: 'racha más larga', silence: 'silencio más largo',
      replyYou: 'lo que sueles tardar en responder', replyThem: 'lo que suele tardar en responder',
      starts: 'conversaciones iniciadas', record: (d) => `día con más mensajes, ${d}`,
      month: 'Mensajes por mes', monthCap: (m, n) => `Mes con más mensajes: ${m}, ${n}.`,
      hour: 'Hora del día', hourCap: (h) => `La mayoría de los mensajes, hacia las ${h}.`,
      foot: 'Son recuentos del chat, no un veredicto.',
      emptyTitle: 'Todavía no hay nada que mostrar.', emptyBody: 'Añade un chat para ver sus números.',
    },
    safe: {
      label: 'Lee esto primero', title: 'Hay partes de este chat que conviene tomarse en serio.',
      body: 'RUMU encontró mensajes que mencionan estos temas. Solo compara palabras, así que puede equivocarse. No te juzga a ti ni a la otra persona.',
      flags: { substances: 'Alcohol y drogas', control: 'Control y vigilancia' },
      count: (n, a, b) => `${n} mensajes · <span class="nowrap">${a} – ${b}</span>`,
      emergency: 'Si alguien está en peligro ahora mismo, llama al número de emergencias de tu zona.',
    },
    chats: {
      title: 'Chats', local: 'Guardados solo en este dispositivo.', meta: (n, a, b) => `${n} mensajes · <span class="nowrap">${a} – ${b}</span>`, add: 'Añadir un chat',
      emptyTitle: 'Todavía no hay chats.', emptyBody: 'Añade uno. Se queda en este dispositivo.',
      others: [['Sam Okafor', 2310, '2026-01-04', '2026-11-30'], ['Inés Roldán', 846, '2026-08-19', '2026-12-02']],
    },
    set: {
      title: 'Ajustes', language: 'Idioma', data: 'Tus datos', stored: (n) => `${n} chats en este dispositivo`,
      del: 'Borrar todo', delMeta: 'Elimina todos los chats y todos los números de este dispositivo.',
      delTitle: '¿Borrar todo?', delBody: 'Se eliminarán de este dispositivo todos los chats y todos los números que RUMU calculó. No se puede deshacer.',
      delYes: 'Borrar todo', delNo: 'Conservar mis chats', about: 'Acerca de', version: 'Versión 0.1.0', age: 'Para mayores de 17 años',
    },
  },
  ja: {
    locale: 'ja', you: 'あなた', me: 'みさき', them: 'はると', themShort: 'はると',
    nav: ['まとめ', 'トーク', '設定'], navLabel: 'メイン', back: '戻る', cancel: 'キャンセル', min: '分', days: '日',
    first: {
      headline: 'そのトーク、数字で見てみよう。',
      lead: 'WhatsAppやLINEのトーク履歴を読み込んで、やりとりを数字で正直に見せます。アカウント登録はいりません。',
      promise: 'この端末から出ないもの',
      items: ['トークはこの端末の中で読み込みます。どこにもアップロードしません。', 'アカウントも、アクセス解析も、広告もありません。', '相手はこのことに同意していません。だから相手のメッセージも、ここから出しません。', '設定から、いつでもすべて削除できます。'],
      check: '17歳以上です。', note: 'RUMUは17歳以上の方向けです。', start: 'はじめる',
    },
    imp: {
      title: 'トークを追加', lead: 'WhatsAppかLINEでトーク履歴を書き出して、そのファイルを選んでください。',
      pick: 'ファイルを選ぶ', meta: '.zip または .txt（WhatsApp・LINE）',
      priv: 'ファイルはこの端末の中で読み込みます。アップロードはしません。',
      paste: 'テキストを貼りつける', pasteLabel: '書き出したトークを貼りつけ', pasteHint: '最初の行から、全文を貼りつけてください。', pasteGo: 'このトークを読み込む',
      how: 'トーク履歴の書き出し方',
      steps: ['WhatsApp（iPhone）：トークを開く → 名前をタップ → チャットをエクスポート → メディアなし', 'WhatsApp（Android）：トークを開く → ⋮ → その他 → チャットをエクスポート → メディアなし', 'LINE：トークを開く → ≡ → 設定 → トーク履歴を送信', 'ファイルをスマホに保存してから、ここで選んでください。'],
      errTitle: 'WhatsAppやLINEのトーク履歴ではないようです。', errBody: 'もう一度トーク履歴を書き出して、.zip か .txt のファイルを選んでください。',
    },
    prog: {
      title: 'トークを読み込んでいます', steps: ['ファイルを開く', 'メッセージを読む', '数える'],
      count: (n) => `これまでに${n}件`, note: 'すべてこの端末の中で処理しています。長いトークは数秒かかります。',
    },
    who: {
      title: 'あなたはどちらですか？', lead: '「あなた」と「相手」を正しく表示するために使います。', count: (n) => `${n}件`, go: '数字を見る',
      dates: '日付の並びはどちらですか？', datesLead: 'このファイルからは判別できませんでした。集計結果に関わります。', dmy: '日/月（31/12）', mdy: '月/日（12/31）',
    },
    ov: {
      heading: (name) => `あなたと${name}`,
      messages: 'メッセージ', share: (a, name, b) => [`あなた ${a}%`, `${name} ${b}%`],
      daysWith: 'やりとりした日数', streak: '最長の連続日数', silence: 'いちばん長い沈黙',
      replyYou: 'あなたのふだんの返信時間', replyThem: '相手のふだんの返信時間',
      starts: '会話を始めた回数', record: (d) => `いちばん多かった日（${d}）`,
      month: '月ごとのメッセージ数', monthCap: (m, n) => `いちばん多かった月：${m}（${n}件）`,
      hour: '時間帯', hourCap: (h) => `いちばん多いのは${h}ごろ。`,
      foot: 'これはトークの記録を数えたものです。良し悪しの判定ではありません。',
      emptyTitle: 'まだ表示するものがありません。', emptyBody: 'トークを追加すると、数字が見られます。',
    },
    safe: {
      label: 'はじめに読んでください', title: 'このトークには、大切に扱いたい内容があります。',
      body: '下のテーマにふれるメッセージが見つかりました。言葉の一致で探しているだけなので、まちがうこともあります。あなたや相手を評価するものではありません。',
      flags: { substances: 'お酒・薬物', control: '束縛・監視' },
      count: (n, a, b) => `${n}件・<span class="nowrap">${a}〜${b}</span>`,
      emergency: 'いま危険な状況なら、ためらわずに緊急通報の番号に電話してください。',
    },
    chats: {
      title: 'トーク', local: 'この端末にだけ保存されています。', meta: (n, a, b) => `${n}件・<span class="nowrap">${a}〜${b}</span>`, add: 'トークを追加',
      emptyTitle: 'まだトークがありません。', emptyBody: '追加したトークは、この端末にだけ保存されます。',
      others: [['ゆうた', 2310, '2026-01-04', '2026-11-30'], ['Sam Okafor', 846, '2026-08-19', '2026-12-02']],
    },
    set: {
      title: '設定', language: '言語', data: 'データ', stored: (n) => `この端末に${n}件のトーク`,
      del: 'すべて削除', delMeta: 'すべてのトークと集計結果を、この端末から消します。',
      delTitle: 'すべて削除しますか？', delBody: 'すべてのトークと集計結果がこの端末から消えます。元に戻せません。',
      delYes: 'すべて削除', delNo: '残しておく', about: 'このアプリについて', version: 'バージョン 0.1.0', age: '17歳以上対象',
    },
  },
};

// ---------------------------------------------------------------- sample numbers (the fictional chat)
const stats = JSON.parse(readFileSync(join(root, 'reference', 'examples', 'sample_stats.json'), 'utf8'));
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fmt = (t) => ({
  n: (x) => new Intl.NumberFormat(t.locale).format(x),
  date: (iso) => new Intl.DateTimeFormat(t.locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso.slice(0, 10) + 'T00:00:00Z')),
  month: (ym) => new Intl.DateTimeFormat(t.locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(ym + '-01T00:00:00Z')),
  mon: (ym) => new Intl.DateTimeFormat(t.locale, { month: 'short', timeZone: 'UTC' }).format(new Date(ym + '-01T00:00:00Z')),
  hour: (h) => `${String(h).padStart(2, '0')}:00`,
});

// ---------------------------------------------------------------- charts, drawn by hand
// A bar with a round top (the pen) and a flat foot.
function bar(x, y, w, h, cls, round = true) {
  if (h <= 0) return '';
  const r = round ? Math.min(w / 2, h) : 0;
  return `<path class="${cls}" d="M${x} ${y + h}V${y + r}a${r} ${r} 0 0 1 ${r}-${r}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}V${y + h}z"/>`;
}
function niceMax(v) {
  const p = 10 ** Math.floor(Math.log10(v));
  return [1, 1.2, 1.6, 2, 3, 4, 5, 6, 8, 10].map((m) => m * p).find((m) => m >= v);
}
function stacked({ a, b, labels, alt, id, tickEvery }) {
  const W = 320, H = 172, left = 34, right = 2, top = 8, bottom = 22;
  const plotW = W - left - right, plotH = H - top - bottom;
  const max = niceMax(Math.max(...a.map((v, i) => v + b[i])));
  const step = plotW / a.length, bw = Math.max(3, Math.min(14, step - 3));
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
function page(lang, title, body, { nav = -1, script = '' } = {}) {
  const t = T[lang];
  const items = ['overview', 'chats', 'settings'].map((name, i) =>
    `<a class="nav__item" href="${name}.${lang}.html"${i === nav ? ' aria-current="page"' : ''}>${icon(name)}<span>${t.nav[i]}</span></a>`).join('\n      ');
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
${nav >= 0 ? `  <nav class="nav" aria-label="${t.navLabel}">
      ${items}
  </nav>\n` : ''}</div>
${script}</body>
</html>
`;
}
const topbar = (inner) => `  <header class="topbar">${inner}</header>`;
const backBar = (t) => topbar(`<button class="icon-btn icon-btn--back" type="button" aria-label="${t.back}">${icon('chevron')}</button>`);
const promiseCard = (t) => `<section class="card card--sunk" aria-labelledby="promise">
        <h2 class="label" id="promise">${t.first.promise}</h2>
        <ul class="facts">
          ${['device', 'no-eye', 'person', 'trash'].map((ic, i) => `<li>${icon(ic)}<span>${t.first.items[i]}</span></li>`).join('\n          ')}
        </ul>
      </section>`;

const screens = {
  'first-run': (t, lang) => page(lang, t.first.start, `${topbar(wordmark)}
  <main class="page">
    <div class="stack" style="--gap: var(--space-5)">
      <div class="stack stack--tight">
        <h1 class="display">${t.first.headline}</h1>
        <p class="lead muted">${t.first.lead}</p>
      </div>
      ${promiseCard(t)}
    </div>
    <form class="page__footer">
      <label class="check"><input type="checkbox" name="age" aria-describedby="age-note"><span><strong>${t.first.check}</strong><br><span class="small muted" id="age-note">${t.first.note}</span></span></label>
      <button class="btn btn--primary btn--block" type="submit">${t.first.start}</button>
    </form>
  </main>`),

  import: (t, lang, v = '') => page(lang, t.imp.title, `${backBar(t)}
  <main class="page">
    <div class="stack" style="--gap: var(--space-5)">
      <div class="page-head">
        <h1>${t.imp.title}</h1>
        <p class="muted">${t.imp.lead}</p>
      </div>
${v === 'error' ? `      <div class="banner banner--bad" role="alert">${icon('notice')}<p><strong class="banner__title">${t.imp.errTitle}</strong>${t.imp.errBody}</p></div>\n` : ''}${v === 'paste' ? `      <div class="field">
        <label class="field__label" for="paste">${t.imp.pasteLabel}</label>
        <textarea class="field__input" id="paste" rows="7" aria-describedby="paste-hint">[10/01/2025, 11:11:02] ${t.me}: ok so
[10/01/2025, 11:11:40] ${t.them}: hm?
[10/01/2025, 11:12:05] ${t.me}: …</textarea>
        <p class="field__hint" id="paste-hint">${t.imp.pasteHint}</p>
      </div>
      <button class="btn btn--primary btn--block" type="button">${t.imp.pasteGo}</button>` : `      <label class="picker">
        ${icon('file')}
        <span class="picker__title">${t.imp.pick}</span>
        <span class="picker__meta">${t.imp.meta}</span>
        <input type="file" accept=".zip,.txt,text/plain,application/zip">
      </label>`}
      <p class="inline-note">${icon('lock')}<span>${t.imp.priv}</span></p>
${v === 'paste' ? '' : `      <button class="btn btn--block" type="button">${icon('paste')}${t.imp.paste}</button>\n`}      <details class="disclosure"${v === 'how' ? ' open' : ''}>
        <summary>${t.imp.how}${icon('chevron')}</summary>
        <ol class="disclosure__body" role="list">
          ${t.imp.steps.map((s) => `<li>${s}</li>`).join('\n          ')}
        </ol>
      </details>
    </div>
  </main>`),

  progress: (t, lang) => {
    const f = fmt(t);
    return page(lang, t.prog.title, `${topbar('<span></span>')}
  <main class="page">
    <div class="stack" style="--gap: var(--space-6)">
      <div class="page-head">
        <h1 id="prog-title">${t.prog.title}</h1>
        <p class="mono muted">WhatsApp Chat - ${esc(t.them)}.zip</p>
      </div>
      <div class="stack stack--tight">
        <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="62" aria-labelledby="prog-title" style="--value: 62"></div>
        <p class="small muted num" aria-live="off">${t.prog.count(f.n(7280))}</p>
      </div>
      <ol class="steps" aria-live="polite">
        <li data-state="done">${icon('check')}<span>${t.prog.steps[0]}</span></li>
        <li data-state="current">${icon('dot')}<span>${t.prog.steps[1]}</span></li>
        <li data-state="waiting">${icon('ring')}<span>${t.prog.steps[2]}</span></li>
      </ol>
      <p class="inline-note">${icon('device')}<span>${t.prog.note}</span></p>
    </div>
    <div class="page__footer">
      <button class="btn btn--quiet btn--block" type="button">${t.cancel}</button>
    </div>
  </main>`);
  },

  'which-one': (t, lang, v = '') => {
    const f = fmt(t);
    return page(lang, t.who.title, `${backBar(t)}
  <main class="page">
    <form class="stack" style="--gap: var(--space-6)">
      <div class="page-head">
        <h1>${t.who.title}</h1>
        <p class="muted">${t.who.lead}</p>
      </div>
      <fieldset class="stack" style="--gap: var(--space-3)">
        <legend class="visually-hidden">${t.who.title}</legend>
        <label class="choice"><input type="radio" name="me" value="A" checked><span class="choice__body"><span class="choice__title">${esc(t.me)}</span><span class="choice__meta num">${t.who.count(f.n(6890))}</span></span></label>
        <label class="choice"><input type="radio" name="me" value="B"><span class="choice__body"><span class="choice__title">${esc(t.them)}</span><span class="choice__meta num">${t.who.count(f.n(4849))}</span></span></label>
      </fieldset>
${v === 'dates' ? `      <div class="stack" style="--gap: var(--space-3)">
        <div class="page-head">
          <h2 id="dates-title">${t.who.dates}</h2>
          <p class="muted small">${t.who.datesLead}</p>
        </div>
        <fieldset class="seg" aria-labelledby="dates-title">
          <label class="seg__option"><input type="radio" name="dates" value="dmy" checked><span>${t.who.dmy}</span></label>
          <label class="seg__option"><input type="radio" name="dates" value="mdy"><span>${t.who.mdy}</span></label>
        </fieldset>
      </div>\n` : ''}    </form>
    <div class="page__footer">
      <button class="btn btn--primary btn--block" type="submit">${t.who.go}</button>
    </div>
  </main>`);
  },

  overview: (t, lang, v = '') => {
    const f = fmt(t), o = t.ov, s = stats;
    if (v === 'empty') {
      return page(lang, t.nav[0], `${topbar(wordmark)}
  <main class="page">
    <div class="empty">
      <svg viewBox="0 0 72 48" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M8 42V30"/><path d="M22 42V18"/><path d="M36 42V24"/><path d="M50 42V8"/><path d="M64 42V20"/></svg>
      <h1 class="card__title">${o.emptyTitle}</h1>
      <p class="muted">${o.emptyBody}</p>
      <a class="btn btn--primary" href="import.${lang}.html">${icon('plus')}${t.chats.add}</a>
    </div>
  </main>`, { nav: 0 });
    }
    const tot = s.totals, a = tot.text.A, b = tot.text.B, pa = Math.round((a / (a + b)) * 100);
    const ma = s.months.map((m) => s.monthly[m].count.A || 0), mb = s.months.map((m) => s.monthly[m].count.B || 0);
    const peakM = s.months[ma.map((x, i) => x + mb[i]).indexOf(Math.max(...ma.map((x, i) => x + mb[i])))];
    const hsum = s.hours.A.map((x, i) => x + s.hours.B[i]), peakH = hsum.indexOf(Math.max(...hsum));
    const [shareA, shareB] = o.share(pa, esc(t.themShort), 100 - pa);
    const legend = `<ul class="legend" aria-hidden="true"><li class="legend__item"><span class="legend__key"></span>${t.you}</li><li class="legend__item"><span class="legend__key legend__key--b"></span>${esc(t.themShort)}</li></ul>`;
    const monthAlt = `${o.month}. ${o.monthCap(f.month(peakM), f.n(ma[s.months.indexOf(peakM)] + mb[s.months.indexOf(peakM)]))}`;
    const safety = `<section class="card card--warn" aria-labelledby="safety-title">
        <p class="card__label label">${icon('notice')}${t.safe.label}</p>
        <h2 class="card__title" id="safety-title">${t.safe.title}</h2>
        <p>${t.safe.body}</p>
        <ul class="facts facts--count">
          <li><strong>${t.safe.flags.substances}</strong><span class="small num">${t.safe.count(3, f.date('2025-06-14'), f.date('2025-11-02'))}</span></li>
          <li><strong>${t.safe.flags.control}</strong><span class="small num">${t.safe.count(2, f.date('2025-08-09'), f.date('2025-08-21'))}</span></li>
        </ul>
        <p class="small">${t.safe.emergency}</p>
      </section>`;
    const tiles = `<section class="stats" aria-label="${t.nav[0]}">
          <div class="stat stat--wide">
            <span class="stat__value">${f.n(tot.messages)}</span>
            <span class="stat__label">${o.messages}</span>
            <div class="stat__split" style="--a: ${pa}" aria-hidden="true"></div>
            <div class="stat__legend"><span class="you">${shareA}</span><span class="them">${shareB}</span></div>
          </div>
          <div class="stat"><span class="stat__value">${f.n(tot.days_active)}</span><span class="stat__label">${o.daysWith}</span></div>
          <div class="stat"><span class="stat__value">${f.n(tot.longest_streak_days)}<span class="stat__unit">${t.days}</span></span><span class="stat__label">${o.streak}</span></div>
          <div class="stat"><span class="stat__value">${s.reply_median_min.A}<span class="stat__unit">${t.min}</span></span><span class="stat__label">${o.replyYou}</span></div>
          <div class="stat"><span class="stat__value">${s.reply_median_min.B}<span class="stat__unit">${t.min}</span></span><span class="stat__label">${o.replyThem}</span></div>
          <div class="stat"><span class="stat__value">${f.n(tot.initiations.A)}<span class="stat__unit">/ ${f.n(tot.initiations.B)}</span></span><span class="stat__label">${o.starts}</span><div class="stat__legend"><span class="you">${t.you}</span><span class="them">${esc(t.themShort)}</span></div></div>
          <div class="stat"><span class="stat__value">${tot.longest_silence_days}<span class="stat__unit">${t.days}</span></span><span class="stat__label">${o.silence}</span></div>
        </section>`;
    const charts = `<section class="card" aria-labelledby="chart-month">
          <div class="stack stack--tight"><h2 class="card__title" id="chart-month">${o.month}</h2>${legend}</div>
          ${stacked({ a: ma, b: mb, labels: s.months.map((m) => f.mon(m)), alt: monthAlt, id: 'chart-month-alt', tickEvery: 3 })}
          <p class="small muted">${o.monthCap(f.month(peakM), f.n(ma[s.months.indexOf(peakM)] + mb[s.months.indexOf(peakM)]))}</p>
        </section>
        <section class="card" aria-labelledby="chart-hour">
          <div class="stack stack--tight"><h2 class="card__title" id="chart-hour">${o.hour}</h2>${legend}</div>
          ${stacked({ a: s.hours.A, b: s.hours.B, labels: s.hours.A.map((_, h) => String(h).padStart(2, '0')), alt: `${o.hour}. ${o.hourCap(f.hour(peakH))}`, id: 'chart-hour-alt', tickEvery: 6 })}
          <p class="small muted">${o.hourCap(f.hour(peakH))}</p>
        </section>`;
    return page(lang, t.nav[0], `${topbar(wordmark)}
  <main class="page page--wide">
    <div class="stack" style="--gap: var(--space-5)">
      <div class="page-head">
        <h1>${o.heading(esc(t.themShort))}</h1>
        <p class="mono muted">${f.date(s.range[0])} – ${f.date(s.range[1])}</p>
      </div>
      ${safety}
      <div class="cols stack" style="--gap: var(--space-5)">
        ${tiles}
        <div class="stack">
        ${charts}
        </div>
      </div>
      <p class="small muted">${o.foot}</p>
    </div>
  </main>`, { nav: 0 });
  },

  chats: (t, lang, v = '') => {
    const f = fmt(t), c = t.chats;
    const row = (name, n, a, b) => `<li><a class="row" href="overview.${lang}.html"><span class="row__lead" aria-hidden="true">${esc([...name][0])}</span><span class="row__body"><span class="row__title">${esc(name)}</span><span class="row__meta num">${c.meta(f.n(n), f.date(a), f.date(b))}</span></span><span class="row__trail">${icon('chevron')}</span></a></li>`;
    const body = v === 'empty' ? `<div class="empty">
        <svg viewBox="0 0 72 48" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 40V24a12 12 0 0 1 24 0v16"/><path d="M38 8v16a12 12 0 0 0 24 0V8"/></svg>
        <h2 class="card__title">${c.emptyTitle}</h2>
        <p class="muted">${c.emptyBody}</p>
        <a class="btn btn--primary" href="import.${lang}.html">${icon('plus')}${c.add}</a>
      </div>` : `<ul class="list">
        ${row(t.them, stats.totals.messages, stats.range[0], stats.range[1])}
        ${c.others.map((o) => row(...o)).join('\n        ')}
      </ul>
      <p class="inline-note">${icon('device')}<span>${c.local}</span></p>`;
    return page(lang, c.title, `${topbar(wordmark)}
  <main class="page">
    <div class="stack" style="--gap: var(--space-5)">
      <div class="page-head__row">
        <h1>${c.title}</h1>
        ${v === 'empty' ? '' : `<a class="btn btn--small" href="import.${lang}.html">${icon('plus')}${c.add}</a>`}
      </div>
      ${body}
    </div>
  </main>`, { nav: 1 });
  },

  settings: (t, lang, v = '') => {
    const s = t.set;
    return page(lang, s.title, `${topbar(wordmark)}
  <main class="page">
    <div class="stack" style="--gap: var(--space-6)">
      <h1>${s.title}</h1>
      <section class="stack stack--tight">
        <h2 class="label" id="set-lang">${s.language}</h2>
        <fieldset class="seg" aria-labelledby="set-lang">
          ${[['en', 'English'], ['es', 'Español'], ['ja', '日本語']].map(([code, name]) => `<label class="seg__option"><input type="radio" name="lang" value="${code}"${code === lang ? ' checked' : ''}><span lang="${code}">${name}</span></label>`).join('\n          ')}
        </fieldset>
      </section>
      <section class="stack stack--tight">
        <h2 class="label">${s.data}</h2>
        <ul class="list">
          <li><div class="row"><span class="row__lead" aria-hidden="true">${icon('device')}</span><span class="row__body"><span class="row__title">${s.stored(3)}</span><span class="row__meta">${t.chats.local}</span></span></div></li>
          <li><button class="row row--danger" type="button" aria-haspopup="dialog"><span class="row__lead" aria-hidden="true">${icon('trash')}</span><span class="row__body"><span class="row__title">${s.del}</span><span class="row__meta">${s.delMeta}</span></span></button></li>
        </ul>
      </section>
      ${promiseCard(t)}
      <section class="stack stack--tight">
        <h2 class="label">${s.about}</h2>
        <ul class="list">
          <li><div class="row"><span class="row__body"><span class="row__title">RUMU</span><span class="row__meta">Rizz up, money up.</span></span><span class="row__trail mono">${s.version}</span></div></li>
          <li><div class="row"><span class="row__body"><span class="row__meta">${s.age}</span></span></div></li>
        </ul>
      </section>
    </div>
  </main>
${v === 'delete' ? `  <dialog class="dialog" aria-labelledby="del-title" aria-describedby="del-body">
    <h2 class="dialog__title" id="del-title">${s.delTitle}</h2>
    <p class="dialog__body" id="del-body">${s.delBody}</p>
    <div class="dialog__actions">
      <button class="btn btn--block" type="button" autofocus>${s.delNo}</button>
      <button class="btn btn--danger btn--block" type="button">${s.delYes}</button>
    </div>
  </dialog>` : ''}`, { nav: 2, script: v === 'delete' ? '<script>document.querySelector("dialog").showModal();</script>\n' : '' });
  },
};

// ---------------------------------------------------------------- write
const variants = [
  ['first-run'], ['import'], ['import', 'error'], ['import', 'paste'], ['import', 'how'], ['progress'],
  ['which-one'], ['which-one', 'dates'], ['overview'], ['overview', 'empty'],
  ['chats'], ['chats', 'empty'], ['settings'], ['settings', 'delete'],
];
const written = [];
for (const lang of Object.keys(T)) {
  for (const [name, v] of variants) {
    const file = `${name}${v ? '-' + v : ''}.${lang}.html`;
    writeFileSync(join(out, file), screens[name](T[lang], lang, v));
    written.push(file);
  }
}

// the contact sheet: every screen in a phone frame
const frames = (lang) => variants.map(([name, v]) => {
  const file = `${name}${v ? '-' + v : ''}.${lang}.html`;
  return `<figure class="phone"><div class="phone__body"><iframe src="${file}" title="${file}" loading="lazy"></iframe></div><figcaption><a href="${file}">${file}</a></figcaption></figure>`;
}).join('\n    ');
writeFileSync(join(out, 'index.html'), `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>RUMU section 1 mockups</title>
<link rel="stylesheet" href="../tokens.css">
<link rel="stylesheet" href="../base.css">
<link rel="stylesheet" href="frame.css">
</head>
<body>
<main class="sheet-page">
  <header class="stack stack--tight">
    <h1>RUMU section 1 mockups</h1>
    <p class="muted">Every screen at 390 × 844, built only from <code>tokens.css</code> and <code>base.css</code>. They follow your system theme. Open one on its own to resize it.</p>
  </header>
  ${Object.keys(T).map((lang) => `<h2 lang="${lang}">${{ en: 'English', es: 'Español', ja: '日本語' }[lang]}</h2>
  <div class="phones">
    ${frames(lang)}
  </div>`).join('\n  ')}
</main>
</body>
</html>
`);
console.log(`${written.length} screens + index.html`);
