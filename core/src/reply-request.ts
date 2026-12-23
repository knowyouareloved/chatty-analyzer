// buildReplyRequest: exactly what would be sent to ask for replies, built on the device and
// shown in the preview; and prepareReply, the one call the app makes: first the stop coach,
// and only when it does not stop, the request.
//
// Masked (phone numbers, addresses, links, handles), cut to REPLY_LIMITS, free of characters
// nobody can see. It works with no chat at all: then it is the message, the vibe, the languages
// and nothing else. Names written inside messages are not removed, as in the narrative: the
// preview shows every word, and a silent rewrite would make the preview a lie.
import { buildEvidence } from './evidence';
import { detectLang, langSigns } from './language';
import { maskPrivate } from './mask';
import type { Message } from './model';
import { findSimilarMoments, foldForSearch } from './moments';
import { choosePeople } from './people';
import { cpSlice } from './py';
import { visibleText } from './reading';
import { remember } from './remember';
import { medianMinutes } from './reply';
import { REPLY_LIMITS as L, type BeforeLine, type Evidence, type Moment, type ReplyLang, type ReplyRequest, type SentThem, type Situation, type StyleProfile, type Vibe } from './reply-types';
import { careOf } from './safety';
import { assessSituation } from './situation';
import { SLANG, SLANG_DATE } from './slang';
import { buildStyleProfile } from './style';

/** A chat and who the reader is in it. */
export interface ReplyChat {
  messages: readonly Message[];
  me: string;
}

export interface ReplyInput {
  /** The message to answer; null for "they have not answered" (never makes a request). */
  incoming: string | null;
  /** Lines just before it from a screenshot. Without them, the chat's own last lines are
   *  used when they belong to this message. */
  before?: readonly BeforeLine[];
  note?: string;
  vibe: Vibe;
  /** The interface language. */
  lang: ReplyLang;
  /** The language to reply in, when the reader has chosen one. */
  replyLang?: ReplyLang;
  avoid?: readonly string[];
  /** Wall clock now, in the convention of Message.ts (local time as if UTC). */
  now?: number;
}

export interface PreparedReply {
  situation: Situation;
  /** Null when the coach stops, and when there is no message to answer. */
  request: ReplyRequest | null;
  /** What the device knows by itself, for a screen that works without any service. Empty
   *  when the coach stops for something serious. */
  local: { style: StyleProfile | null; evidence: Evidence[]; moments: Moment[] };
}

const HOUR = 3_600_000;
const clean = (text: string, max: number): string => cpSlice(maskPrivate(visibleText(text)), max).trim();

// Copies, because the preview lets a reader take parts out of what it is given.
const profileOf = (messages: readonly Message[], name: string): StyleProfile => structuredClone(remember(messages, `style of ${name}`, () => buildStyleProfile(messages, name)));
const evidenceOf = (chat: ReplyChat): Evidence[] => structuredClone(remember(chat.messages, `evidence for ${chat.me}`, () => buildEvidence(chat.messages, chat.me)));

interface FromChat {
  lines: BeforeLine[];
  /** Positions in the chat that must not come back as "earlier moments". */
  used: Set<number>;
}

/** The lines just before the incoming message, from the chat. Only when the message is the last
 *  thing the chat holds (nothing of the reader's after it, or it has been answered already), or
 *  the chat ends less than a day before now: an old export knows nothing about today. */
function linesBefore(chat: ReplyChat, incoming: string, now: number | undefined): FromChat {
  const none: FromChat = { lines: [], used: new Set() };
  let them: string;
  try {
    them = choosePeople(chat.messages, chat.me).A;
  } catch {
    return none;
  }
  const texts: number[] = [];
  for (let i = chat.messages.length - 1; i >= 0 && texts.length < 40; i--) {
    const m = chat.messages[i] as Message;
    if (m.kind === 'text' && (m.sender === them || m.sender === chat.me) && m.text.trim() !== '') texts.push(i);
  }
  const wanted = foldForSearch(visibleText(incoming));
  const answered = texts.findIndex((i) => (chat.messages[i] as Message).sender !== them);
  const found = texts.findIndex((i) => (chat.messages[i] as Message).sender === them && foldForSearch(visibleText((chat.messages[i] as Message).text)) === wanted);
  const at = found >= 0 && (answered < 0 || found < answered) ? found : -1;
  const used = new Set<number>();
  let from = 0;
  let until: number;
  if (at >= 0) {
    for (let k = 0; k <= at; k++) used.add(texts[k] as number);
    from = at + 1;
    until = (chat.messages[texts[at] as number] as Message).ts;
  } else {
    const last = chat.messages[texts[0] ?? -1];
    if (last === undefined || now === undefined || now - last.ts > 24 * HOUR) return none;
    until = Math.max(now, last.ts);
  }
  const lines: BeforeLine[] = [];
  for (const i of texts.slice(from)) {
    const m = chat.messages[i] as Message;
    if (lines.length >= L.before || until - m.ts > 24 * HOUR) break;
    used.add(i);
    lines.push({ sender: m.sender === them ? 'them' : 'you', text: m.text, id: `m${i}`, iso: m.iso });
  }
  return { lines: lines.reverse(), used };
}

function replyLanguage(input: ReplyInput, before: readonly BeforeLine[], style: StyleProfile | null, them: StyleProfile | null): ReplyLang {
  if (input.replyLang !== undefined) return input.replyLang;
  const main = (p: StyleProfile | null): ReplyLang | null => {
    if (p === null || !p.enough) return null;
    const best = (Object.entries(p.langs) as [ReplyLang, number][]).reduce((a, b) => (b[1] > a[1] ? b : a));
    return best[1] > 0 ? best[0] : null;
  };
  const asked = langSigns(input.incoming ?? '');
  const mine = main(style);
  // The message in front of the reader decides when its language is plain: people switch. One
  // borrowed word ("gracias!") decides only if the reader writes that language too.
  if (asked !== null && (mine === null || asked.signs >= 2 || (style as StyleProfile).langs[asked.lang] >= 0.1)) return asked.lang;
  if (mine !== null) return mine;
  for (const b of [...before].reverse()) {
    const l = detectLang(b.text);
    if (l !== null) return l;
  }
  return main(them) ?? input.lang;
}

function aboutThem(chat: ReplyChat, them: string, p: StyleProfile): SentThem {
  const gaps: number[] = [];
  let prev: Message | undefined;
  for (const m of chat.messages) {
    if (m.sender !== them && m.sender !== chat.me) continue;
    if (prev !== undefined && prev.sender !== m.sender && m.sender === them) {
      const gap = (m.ts - prev.ts) / 60_000;
      if (gap >= 0 && gap < 24 * 60) gaps.push(gap);
    }
    prev = m;
  }
  return { messages: p.messages, length: p.length, emoji: p.emoji.share, replyMedianMin: medianMinutes(gaps), langs: p.langs };
}

interface Known {
  before: BeforeLine[];
  used: Set<number>;
  style: StyleProfile | null;
  them: { name: string; profile: StyleProfile } | null;
}

function readKnown(chat: ReplyChat | null, input: ReplyInput): Known {
  const given = (input.before ?? []).slice(-L.before);
  if (chat === null) return { before: given, used: new Set(), style: null, them: null };
  let name: string | null = null;
  try {
    name = choosePeople(chat.messages, chat.me).A;
  } catch { /* one person or none */ }
  const own = given.length > 0 || input.incoming === null ? { lines: given, used: new Set<number>() } : linesBefore(chat, input.incoming, input.now);
  return {
    before: own.lines, used: own.used,
    style: profileOf(chat.messages, chat.me),
    them: name === null ? null : { name, profile: profileOf(chat.messages, name) },
  };
}

function assemble(chat: ReplyChat | null, input: ReplyInput & { incoming: string }, known: Known, evidence: readonly Evidence[], moments: readonly Moment[]): ReplyRequest | null {
  const incoming = clean(input.incoming, L.incoming);
  if (incoming === '') return null;
  const note = clean(input.note ?? '', L.note);
  const before = known.before.map((b) => ({ ...b, text: clean(b.text, L.beforeText) })).filter((b) => b.text !== '')
    .map((b): BeforeLine => ({ sender: b.sender, text: b.text, ...(b.id === undefined ? {} : { id: b.id }), ...(b.iso === undefined ? {} : { iso: b.iso }) }));
  const care = careOf([input.incoming, input.note ?? '', ...known.before.map((b) => b.text)]);
  const replyLang = replyLanguage(input, known.before, known.style, known.them?.profile ?? null);
  const request: ReplyRequest = { v: 1, lang: input.lang, replyLang, vibe: input.vibe, incoming: { text: incoming }, care };
  if (before.length > 0) request.before = before;
  if (note !== '') request.note = note;
  if (known.style?.enough) {
    const { v: _v, enough: _enough, ...style } = known.style;
    request.style = style;
  }
  if (chat !== null && known.them?.profile.enough) request.them = aboutThem(chat, known.them.name, known.them.profile);
  const masked = moments.slice(0, L.moments).filter((m) => m.them !== '' && m.you !== '').map((m) => ({ ...m }));
  if (masked.length > 0) request.moments = masked;
  if (evidence.length > 0) request.evidence = evidence.slice(0, L.evidence).map((e) => ({ ...e }));
  // Slang only where a light tone is wanted, nothing serious is near, and the reader is not
  // somebody who writes です / ます.
  if (input.vibe === 'playful' && care.length === 0 && (known.style?.formality ?? 0) < 0.5) request.slang = { date: SLANG_DATE, entries: SLANG[replyLang].map((e) => ({ ...e })) };
  const avoid = (input.avoid ?? []).slice(-L.avoid).map((a) => clean(a, L.avoidText)).filter((a) => a !== '');
  if (avoid.length > 0) request.avoid = avoid;
  return request;
}

/** The request for a message, with or without a chat; null when the message is empty. It does
 *  not ask whether there should be one: prepareReply does. */
export function buildReplyRequest(chat: ReplyChat | null, input: ReplyInput): ReplyRequest | null {
  if (input.incoming === null) return null;
  const known = readKnown(chat, input);
  const evidence = chat === null ? [] : evidenceOf(chat);
  const moments = chat === null ? [] : findSimilarMoments(chat.messages, input.incoming, { me: chat.me, exclude: known.used });
  return assemble(chat, { ...input, incoming: input.incoming }, known, evidence, moments);
}

/** Everything the app needs for one message, in the order that keeps people safe: the coach
 *  first; when it stops there is no request, not even an unsent one. */
export function prepareReply(chat: ReplyChat | null, input: ReplyInput): PreparedReply {
  const known = readKnown(chat, input);
  const situation = assessSituation(chat?.messages ?? [], input.incoming, {
    ...(chat === null ? {} : { me: chat.me }),
    before: known.before,
    ...(input.note === undefined || input.note.trim() === '' ? {} : { note: input.note }),
    ...(input.now === undefined ? {} : { now: input.now }),
  });
  if (situation.stop) return { situation, request: null, local: { style: known.style, evidence: [], moments: [] } };
  const evidence = chat === null ? [] : evidenceOf(chat);
  const moments = chat === null || input.incoming === null ? [] : findSimilarMoments(chat.messages, input.incoming, { me: chat.me, exclude: known.used });
  const request = input.incoming === null ? null : assemble(chat, { ...input, incoming: input.incoming }, known, evidence, moments);
  return { situation, request, local: { style: known.style, evidence, moments } };
}
