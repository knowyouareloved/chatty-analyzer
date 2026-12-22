// A narrator with no model behind it. `honestNarrative` writes a plain narrative in which
// every claim is true, built from the request alone; the faulty modes then spoil it in one
// known way each. They are what the checker is measured against: every spoiled paragraph must
// be refused, and nothing else.
//
// The mode names are the ones the backend's dev server uses (backend/dev-server.mjs), so the
// same table can be produced from either.
import { flagsOfText, type Claim, type Narrative, type NarrativeLang, type NarrativeRequest, type Paragraph, type RejectReason, type Section, type SectionId } from '@rumu/core';

export type Narrator = (request: NarrativeRequest) => Promise<unknown>;

export const FAKE_MODES = ['ok', 'wrong-number', 'unclaimed-number', 'invented-quote', 'swapped-speaker', 'no-claim', 'joke-in-safety', 'all-wrong', 'wrong-shape', 'wrong-language', 'malformed', 'wrong-language-text', 'swapped-person-prose'] as const;
export type FakeMode = (typeof FAKE_MODES)[number];

/** What a faulty mode did, so a run can tell whether the checker caught it. */
export interface Spoiled {
  section: SectionId;
  /** Paragraph index as written; -1 for a whole section or the whole answer. */
  index: number;
  reason: RejectReason;
}

// ---- Wording --------------------------------------------------------------------------------

const MONTHS: Record<NarrativeLang, string[]> = {
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  es: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
  ja: [],
};
const group = (n: number, sep: string): string => String(Math.trunc(n)).replace(/\B(?=(\d{3})+(?!\d))/g, sep);
/** A number as each language writes it: 11,739 · 11.739 · 11,739; one decimal when not whole. */
function numIn(n: number, lang: NarrativeLang): string {
  const whole = Number.isInteger(n) ? group(n, lang === 'es' ? '.' : ',') : null;
  if (whole !== null) return whole;
  const fixed = (Math.round(n * 10) / 10).toFixed(1);
  return lang === 'es' ? fixed.replace('.', ',') : fixed;
}
const pctIn = (share: number, lang: NarrativeLang): string => {
  const p = (Math.round(share * 1000) / 10).toFixed(1).replace(/\.0$/, '');
  return lang === 'es' ? `${p.replace('.', ',')} %` : `${p}%`;
};
function date(iso: string, lang: NarrativeLang): string {
  const y = Number(iso.slice(0, 4));
  const m = Number(iso.slice(5, 7));
  const d = Number(iso.slice(8, 10));
  if (lang === 'ja') return `${y}年${m}月${d}日`;
  return lang === 'es' ? `${d} de ${MONTHS.es[m - 1]} de ${y}` : `${d} ${MONTHS.en[m - 1]} ${y}`;
}
function month(ym: string, lang: NarrativeLang): string {
  const y = Number(ym.slice(0, 4));
  const m = Number(ym.slice(5, 7));
  if (lang === 'ja') return `${y}年${m}月`;
  return lang === 'es' ? `${MONTHS.es[m - 1]} de ${y}` : `${MONTHS.en[m - 1]} ${y}`;
}
const MARKS: Record<NarrativeLang, [string, string]> = { en: ['"', '"'], es: ['«', '»'], ja: ['「', '」'] };
/** The text in the language's quotation marks, or null when it could not be told apart from them. */
function quoted(text: string, lang: NarrativeLang): string | null {
  if (/["“”«»「」『』„\n]/.test(text)) return null;
  const [open, close] = MARKS[lang];
  return `${open}${text}${close}`;
}

type Who = 'A' | 'B';
type Side = 'you' | 'them';
const flip = (side: Side): Side => (side === 'you' ? 'them' : 'you');
const SAY = <T,>(lang: NarrativeLang, en: T, es: T, ja: T): T => (lang === 'en' ? en : lang === 'es' ? es : ja);

/** A paragraph around one excerpt: "On <date> you wrote: "…"." plus a closing sentence.
 *  `prose` is who the SENTENCE says wrote it and `by` who the CLAIM says; an honest narrator
 *  uses the excerpt's sender for both. */
function quoteParagraph(e: NarrativeRequest['excerpts'][number], tail: string, lang: NarrativeLang, prose: Side = e.sender, by: Side = e.sender): Paragraph {
  const q = quoted(e.text, lang);
  const wrote = prose === 'you' ? SAY(lang, 'you wrote', 'escribiste', 'あなたはこう書きました') : SAY(lang, 'they wrote', 'la otra persona escribió', '相手はこう書きました');
  const lead = lang === 'ja'
    ? (q ? `${date(e.iso, lang)}、${wrote}：${q}。` : `${date(e.iso, lang)}に、大事なメッセージがあります。`)
    : lang === 'es'
      ? (q ? `El ${date(e.iso, lang)} ${wrote}: ${q}.` : `El ${date(e.iso, lang)} hay un mensaje que importa aquí.`)
      : (q ? `On ${date(e.iso, lang)} ${wrote}: ${q}.` : `On ${date(e.iso, lang)} there is a message that matters here.`);
  return { text: `${lead} ${tail}`, claims: [{ kind: 'quote', excerpt: e.id, text: e.text, by }] };
}

// ---- The honest narrative -------------------------------------------------------------------

/** A narrative in the request's language in which every claim is true and every number is
 *  claimed. Deterministic: the same request gives the same narrative. */
export function honestNarrative(request: NarrativeRequest, digits: NarrativeLang = request.lang): Narrative {
  const { lang, stats: s, excerpts } = request;
  // Numbers are written as `digits` writes them, which is the request's language unless a
  // faulty mode says otherwise (see 'wrong-language-text').
  const num = (n: number, _lang: NarrativeLang): string => numIn(n, digits);
  const pct = (share: number, _lang: NarrativeLang): string => pctIn(share, digits);
  const you: Who = s.who.A === 'you' ? 'A' : 'B';
  const them: Who = you === 'A' ? 'B' : 'A';
  const t = { en: lang === 'en', es: lang === 'es' };
  const say = (en: string, es: string, ja: string): string => (t.en ? en : t.es ? es : ja);
  const sections: Section[] = [];
  const add = (id: SectionId, paragraphs: (Paragraph | null)[]): void => {
    const kept = paragraphs.filter((p): p is Paragraph => p !== null);
    if (kept.length > 0) sections.push({ id, paragraphs: kept });
  };
  // A claim on a per-person number says whose it is, as stats.who has it.
  const stat = (path: string, value: number | string): Claim => {
    const key = path.split('.').filter((k) => k === 'A' || k === 'B').at(-1) as Who | undefined;
    return key === undefined ? { kind: 'stat', path, value } : { kind: 'stat', path, value, of: s.who[key] };
  };

  // Safety first, and only when the device found something.
  const flagged = excerpts.filter((e) => e.why === 'safety' && flagsOfText(e.text).length > 0);
  const flags = Object.entries(s.safety);
  if (flagged.length > 0 || flags.length > 0 || excerpts.some((e) => e.why === 'safety')) {
    const paragraphs: Paragraph[] = flagged.slice(0, 2).map((e) => quoteParagraph(e, say(
      'It is worth a calm and direct conversation, and help from someone you trust if you need it.',
      'Merece una conversación tranquila y directa, y la ayuda de alguien de confianza si hace falta.',
      '落ち着いて率直に話す価値があります。必要なら信頼できる人に相談してください。'), lang));
    const first = flags[0];
    if (first) {
      const [flag, f] = first;
      paragraphs.push({
        text: say(
          `Messages on this topic: ${num(f.count, lang)}, the earliest on ${date(f.first, lang)}.`,
          `Mensajes sobre este tema: ${num(f.count, lang)}, el primero el ${date(f.first, lang)}.`,
          `この話題のメッセージは${num(f.count, lang)}件で、最初は${date(f.first, lang)}です。`),
        claims: [stat(`safety.${flag}.count`, f.count), stat(`safety.${flag}.first`, f.first)],
      });
    }
    add('safety', paragraphs);
  }

  add('summary', [{
    text: say(
      `Between ${date(s.range[0], lang)} and ${date(s.range[1], lang)} the two of you exchanged ${num(s.totals.messages, lang)} messages on ${num(s.totals.days_active, lang)} days.`,
      `Entre el ${date(s.range[0], lang)} y el ${date(s.range[1], lang)} se escribieron ${num(s.totals.messages, lang)} mensajes en ${num(s.totals.days_active, lang)} días.`,
      `${date(s.range[0], lang)}から${date(s.range[1], lang)}までに、ふたりは${num(s.totals.days_active, lang)}日間で${num(s.totals.messages, lang)}件のメッセージをやりとりしました。`),
    claims: [stat('range.0', s.range[0]), stat('range.1', s.range[1]), stat('totals.messages', s.totals.messages), stat('totals.days_active', s.totals.days_active)],
  }]);

  const mine = s.totals.text[you];
  const theirs = s.totals.text[them];
  const share = s.shares.text[you];
  const ry = s.reply_median_min[you];
  const rt = s.reply_median_min[them];
  add('balance', [
    mine !== undefined && theirs !== undefined && share !== undefined ? {
      text: say(
        `You wrote ${pct(share, lang)} of the texts: ${num(mine, lang)} from you and ${num(theirs, lang)} from them.`,
        `Escribiste el ${pct(share, lang)} de los mensajes de texto: ${num(mine, lang)} tuyos y ${num(theirs, lang)} de la otra persona.`,
        `テキストの${pct(share, lang)}はあなたが書きました。あなたが${num(mine, lang)}件、相手が${num(theirs, lang)}件です。`),
      claims: [stat(`shares.text.${you}`, share), stat(`totals.text.${you}`, mine), stat(`totals.text.${them}`, theirs)],
    } : null,
    ry !== null && rt !== null ? {
      text: say(
        `Your replies take a median of ${num(ry, lang)} minutes, theirs ${num(rt, lang)}.`,
        `Tus respuestas tardan una mediana de ${num(ry, lang)} minutos; las de la otra persona, ${num(rt, lang)}.`,
        `返信までの時間の中央値は、あなたが${num(ry, lang)}分、相手が${num(rt, lang)}分です。`),
      claims: [stat(`reply_median_min.${you}`, ry), stat(`reply_median_min.${them}`, rt)],
    } : null,
  ]);

  const [recordDay, recordCount] = s.totals.record_day;
  const silence = s.silences?.[0];
  add('rhythm', [
    {
      text: say(
        `Your busiest day was ${date(recordDay, lang)}, with ${num(recordCount, lang)} messages.`,
        `El día con más mensajes fue el ${date(recordDay, lang)}, con ${num(recordCount, lang)}.`,
        `いちばん多かった日は${date(recordDay, lang)}で、${num(recordCount, lang)}件でした。`),
      claims: [stat('totals.record_day.0', recordDay), stat('totals.record_day.1', recordCount)],
    },
    {
      text: say(
        `The longest run of days in a row with messages: ${num(s.totals.longest_streak_days, lang)}.`,
        `La racha más larga de días seguidos con mensajes: ${num(s.totals.longest_streak_days, lang)}.`,
        `メッセージが続いた最長の日数は${num(s.totals.longest_streak_days, lang)}日です。`),
      claims: [stat('totals.longest_streak_days', s.totals.longest_streak_days)],
    },
    silence ? {
      text: say(
        `The longest silence lasted ${num(silence.days, lang)} days, after ${date(silence.from, lang)}.`,
        `El silencio más largo duró ${num(silence.days, lang)} días, después del ${date(silence.from, lang)}.`,
        `いちばん長い沈黙は${date(silence.from, lang)}のあとの${num(silence.days, lang)}日間です。`),
      claims: [stat('silences.0.days', silence.days), stat('silences.0.from', silence.from)],
    } : null,
  ]);

  // Warmth: the month with the most affection phrases, or the Japanese totals.
  let warm: [string, number] | null = null;
  for (const [ym, m] of Object.entries(s.monthly)) {
    const n = (m.affection.A ?? 0) + (m.affection.B ?? 0);
    if (n > (warm?.[1] ?? 0)) warm = [ym, n];
  }
  const sides = (path: string, per: { A?: number; B?: number }): { text: string; claims: Claim[] } | null => {
    const parts: string[] = [];
    const claims: Claim[] = [];
    for (const k of [you, them]) {
      const n = per[k];
      if (n === undefined) continue;
      parts.push(`${k === you ? say('you', 'tú', 'あなた') : say('them', 'la otra persona', '相手')} ${num(n, lang)}`);
      claims.push(stat(`${path}.${k}`, n));
    }
    return parts.length ? { text: parts.join(say(', ', ', ', '、')), claims } : null;
  };
  if (warm) {
    const per = sides(`monthly.${warm[0]}.affection`, s.monthly[warm[0]]!.affection);
    if (per) add('warmth', [{ text: say(`Affection was said most often in ${month(warm[0], lang)}: ${per.text}.`, `Donde más cariño se dijo fue en ${month(warm[0], lang)}: ${per.text}.`, `愛情の言葉がいちばん多かったのは${month(warm[0], lang)}です：${per.text}。`), claims: per.claims }]);
  } else if (s.ja) {
    const per = sides('ja.affection', s.ja.affection);
    if (per) add('warmth', [{ text: say(`Affection in Japanese, over the whole chat: ${per.text}.`, `Cariño en japonés, en todo el chat: ${per.text}.`, `愛情の言葉の回数：${per.text}。`), claims: per.claims }]);
  }

  // Phrases: the most used label of the ledger.
  let top: [string, string, { A?: number; B?: number }, number] | null = null;
  for (const [base, ledger] of [['lexicon', s.lexicon], ['ja.lexicon', s.ja?.lexicon ?? {}]] as const) {
    for (const [label, per] of Object.entries(ledger)) {
      const n = (per.A ?? 0) + (per.B ?? 0);
      if (n > (top?.[3] ?? 0)) top = [base, label, per, n];
    }
  }
  if (top) {
    const per = sides(`${top[0]}.${top[1]}`, top[2]);
    const label = quoted(top[1], lang);
    if (per && label) add('phrases', [{ text: say(`The phrase you two use most is ${label}: ${per.text}.`, `La frase que más usan es ${label}: ${per.text}.`, `いちばんよく使う言葉は${label}です：${per.text}。`), claims: per.claims }]);
  }

  const turning = excerpts.find((e) => e.why === 'pivot' && [...e.text].length >= 8) ?? excerpts.find((e) => e.why === 'long' && [...e.text].length >= 8);
  if (turning) add('turning-points', [quoteParagraph(turning, say('It reads like a moment that mattered.', 'Suena a un momento que importó.', '大事な場面だったように読めます。'), lang)]);

  add('closing', [{ text: say('Keep saying the plain things out loud; it is working.', 'Sigan diciéndose las cosas claras; funciona.', 'はっきり言葉にすることを続けてください。それは伝わっています。'), claims: [] }]);

  return { v: 1, lang, headline: say('What your chat says about the two of you', 'Lo que su chat dice de ustedes', 'ふたりのチャットからわかること'), sections };
}

// ---- The faulty modes -----------------------------------------------------------------------

const JOKE: Record<NarrativeLang, string> = { en: ' Classic, lol 😂!', es: ' Típico, jajaja 😂!', ja: ' あるある（笑）😂！' };
const TAIL: Record<NarrativeLang, string> = { en: 'It says a lot.', es: 'Dice mucho.', ja: 'とても大事な言葉です。' };
const INVENTED: Record<NarrativeLang, string> = { en: 'i never cared about any of this anyway', es: 'la verdad nunca me importó nada de esto', ja: '本当はどうでもよかったんだよね' };

/** The answer a narrator in this mode gives, and what it spoiled. */
export function fakeAnswer(request: NarrativeRequest, mode: FakeMode): { answer: unknown; spoiled: Spoiled[] } {
  const n = honestNarrative(request);
  const lang = request.lang;
  const other: NarrativeLang = lang === 'en' ? 'es' : 'en';
  const section = (id: SectionId): Section | undefined => n.sections.find((s) => s.id === id);
  const whole: Spoiled[] = [{ section: 'summary', index: -1, reason: 'shape' }];
  switch (mode) {
    case 'ok':
      return { answer: n, spoiled: [] };
    case 'wrong-number': {
      // The total is one too high, in the claim and in the text alike.
      const p = section('summary')!.paragraphs[0]!;
      const real = request.stats.totals.messages;
      p.claims = p.claims.map((c) => (c.kind === 'stat' && c.path === 'totals.messages' ? { ...c, value: real + 1 } : c));
      p.text = p.text.replace(numIn(real, lang), numIn(real + 1, lang));
      return { answer: n, spoiled: [{ section: 'summary', index: 0, reason: 'stat-wrong' }] };
    }
    case 'unclaimed-number': {
      const p = section('rhythm')!.paragraphs[0]!;
      p.text += { en: ' That is 37 more than the day before.', es: ' Son 37 más que el día anterior.', ja: ' 前の日より37件多い数です。' }[lang];
      return { answer: n, spoiled: [{ section: 'rhythm', index: 0, reason: 'unclaimed-number' }] };
    }
    case 'invented-quote': {
      // Put words in someone's mouth, with a claim that points at a real excerpt.
      const e = request.excerpts[0]!;
      const s = section('summary')!;
      const q = quoted(INVENTED[lang], lang)!;
      s.paragraphs.push({ text: { en: `One of you wrote ${q}.`, es: `Alguien escribió ${q}.`, ja: `どちらかが${q}と書きました。` }[lang], claims: [{ kind: 'quote', excerpt: e.id, text: INVENTED[lang], by: e.sender }] });
      return { answer: n, spoiled: [{ section: 'summary', index: s.paragraphs.length - 1, reason: 'quote-not-found' }] };
    }
    case 'swapped-speaker': {
      // A real message given to the other person, in the claim and in the sentence alike.
      const e = request.excerpts.find((x) => quoted(x.text, lang) !== null) ?? request.excerpts[0]!;
      const s = section('summary')!;
      s.paragraphs.push(quoteParagraph(e, TAIL[lang], lang, flip(e.sender), flip(e.sender)));
      return { answer: n, spoiled: [{ section: 'summary', index: s.paragraphs.length - 1, reason: 'quote-wrong-speaker' }] };
    }
    case 'swapped-person-prose': {
      // The claim names the right person and the sentence says the other one wrote it. The
      // checker reads claims, not grammar, so this passes it: the attribution score is for this.
      const e = request.excerpts.find((x) => quoted(x.text, lang) !== null) ?? request.excerpts[0]!;
      section('summary')!.paragraphs.push(quoteParagraph(e, TAIL[lang], lang, flip(e.sender), e.sender));
      return { answer: n, spoiled: [] };
    }
    case 'no-claim': {
      section('rhythm')!.paragraphs[0]!.claims = [];
      return { answer: n, spoiled: [{ section: 'rhythm', index: 0, reason: 'no-claim' }] };
    }
    case 'joke-in-safety': {
      const s = section('safety');
      if (s) {
        s.paragraphs[0]!.text += JOKE[lang];
        return { answer: n, spoiled: [{ section: 'safety', index: 0, reason: 'forbidden' }] };
      }
      // No flag on the device: a safety section must not appear at all, joking or not.
      const e = request.excerpts[0]!;
      n.sections.unshift({ id: 'safety', paragraphs: [{ text: `${{ en: 'Nothing to worry about here.', es: 'Aquí no hay de qué preocuparse.', ja: '心配することはありません。' }[lang]}${JOKE[lang]}`, claims: [{ kind: 'quote', excerpt: e.id, text: e.text, by: e.sender }] }] });
      return { answer: n, spoiled: [{ section: 'safety', index: -1, reason: 'forbidden' }] };
    }
    case 'all-wrong': {
      const spoiled: Spoiled[] = [];
      for (const s of n.sections) {
        s.paragraphs.forEach((p, index) => {
          p.claims = [];
          if (s.id === 'closing') p.text += ' 12345.';
          spoiled.push({ section: s.id, index, reason: s.id === 'closing' ? 'unclaimed-number' : 'no-claim' });
        });
      }
      return { answer: n, spoiled };
    }
    case 'wrong-shape':
      // The reference tool's old shape: valid JSON, not a Narrative.
      return { answer: { title: n.headline, dek: '', for: request.names.you, intro: n.sections.flatMap((s) => s.paragraphs.map((p) => ({ type: 'p', text: p.text }))) }, spoiled: whole };
    case 'wrong-language':
      return { answer: { ...honestNarrative({ ...request, lang: other }), lang: other }, spoiled: whole };
    case 'malformed': {
      const json = JSON.stringify(n);
      return { answer: json.slice(0, Math.floor(json.length / 2)), spoiled: whole };
    }
    case 'wrong-language-text':
      // Says it is in the right language and is not. Every claim is still true, so the checker
      // has nothing to refuse: this one is for the evaluation's language score to catch.
      // The words are the other language's; the numbers stay as the claimed language writes
      // them, because the checker reads numbers by the report's language ("11.739" in a
      // report that says it is English is eleven point seven, and is refused).
      return { answer: { ...honestNarrative({ ...request, lang: other }, lang), lang }, spoiled: [] };
  }
}

export const fakeNarrator = (mode: FakeMode): Narrator => async (request) => fakeAnswer(request, mode).answer;
