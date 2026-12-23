// validateReplyRequest: is this value a ReplyRequest, inside every limit? For whoever receives
// one (the backend, a stored agreement). It names the field that is wrong and never repeats
// what was in it. An unknown key is refused, not ignored: the user agreed to send what the
// preview showed, so anything else in the body is a mistake worth stopping.
import { cpLength } from './py';
import { visible } from './reading';
import { CARE_TOPICS } from './safety';
import { EVIDENCE_COMPARISONS, EVIDENCE_KEYS, REPLY_LIMITS as L, VIBES, type ReplyRequest } from './reply-types';

export type ReplyRequestCheck =
  | { ok: true; request: ReplyRequest }
  /** `where` is the path of the field ("moments[1].them"); `tooLong` when only its size is wrong. */
  | { ok: false; where: string; tooLong: boolean };

class Bad extends Error {
  readonly where: string;
  readonly tooLong: boolean;
  constructor(where: string, tooLong = false) {
    super(where);
    this.where = where;
    this.tooLong = tooLong;
  }
}

type Obj = Record<string, unknown>;
const LANGS = ['en', 'es', 'ja'];
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/;
/** Counts are counts of messages: whole, not negative, and nothing a chat could not hold. */
const COUNT_MAX = 100_000_000;

function object(v: unknown, where: string, required: readonly string[], optional: readonly string[] = []): Obj {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new Bad(where);
  for (const k of required) if (!Object.hasOwn(v, k)) throw new Bad(where === '' ? k : `${where}.${k}`);
  // The name of an unknown key is content too, so only its place is told.
  for (const k of Object.keys(v)) if (!required.includes(k) && !optional.includes(k)) throw new Bad(where);
  return v as Obj;
}
function text(v: unknown, where: string, max: number, min = 1): void {
  if (typeof v !== 'string') throw new Bad(where);
  if (v.length > max * 2 || cpLength(v) > max) throw new Bad(where, true);
  // Nothing a reader cannot see: the preview would not show it, and half a character or a NUL
  // can make a provider refuse the whole call.
  if (cpLength(v) < min || (min > 0 && v.trim() === '') || !visible(v)) throw new Bad(where);
}
function list(v: unknown, where: string, max: number, each: (item: unknown, at: string) => void): void {
  if (!Array.isArray(v)) throw new Bad(where);
  if (v.length > max) throw new Bad(where, true);
  for (let i = 0; i < v.length; i++) each(v[i], `${where}[${i}]`);
}
function oneOf(v: unknown, where: string, allowed: readonly unknown[]): void {
  if (!allowed.includes(v)) throw new Bad(where);
}
function count(v: unknown, where: string): void {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > COUNT_MAX) throw new Bad(where);
}
function share(v: unknown, where: string): void {
  if (typeof v !== 'number' || !(v >= 0 && v <= 1)) throw new Bad(where);
}
function iso(v: unknown, where: string): void {
  if (typeof v !== 'string' || !ISO.test(v)) throw new Bad(where);
}
function uniqueId(v: unknown, where: string, seen: Set<string>): void {
  text(v, where, L.id);
  if (seen.has(v as string)) throw new Bad(where);
  seen.add(v as string);
}
function shares(v: unknown, where: string, keys: readonly string[]): void {
  const o = object(v, where, keys);
  for (const k of keys) share(o[k], `${where}.${k}`);
}
function lengths(v: unknown, where: string): void {
  const o = object(v, where, ['low', 'median', 'high']);
  for (const k of ['low', 'median', 'high']) if (typeof o[k] !== 'number' || !((o[k] as number) >= 0 && (o[k] as number) <= COUNT_MAX)) throw new Bad(`${where}.${k}`);
}

function style(v: unknown): void {
  const o = object(v, 'style', ['messages', 'length', 'emoji', 'capitals', 'ending', 'laugh', 'openers', 'phrases', 'langs', 'formality']);
  count(o.messages, 'style.messages');
  lengths(o.length, 'style.length');
  const e = object(o.emoji, 'style.emoji', ['share', 'top']);
  share(e.share, 'style.emoji.share');
  list(e.top, 'style.emoji.top', L.emoji, (x, at) => text(x, at, 16));
  if (o.capitals !== null) share(o.capitals, 'style.capitals');
  shares(o.ending, 'style.ending', ['none', 'period', 'question', 'exclamation', 'other']);
  const l = object(o.laugh, 'style.laugh', ['share', 'top']);
  share(l.share, 'style.laugh.share');
  if (l.top !== null) text(l.top, 'style.laugh.top', 16);
  list(o.openers, 'style.openers', L.openers, (x, at) => text(x, at, L.phraseText));
  list(o.phrases, 'style.phrases', L.phrases, (x, at) => text(x, at, L.phraseText));
  shares(o.langs, 'style.langs', LANGS);
  if (o.formality !== null) share(o.formality, 'style.formality');
}

function run(v: unknown): ReplyRequest {
  const o = object(v, '', ['v', 'lang', 'replyLang', 'vibe', 'incoming', 'care'], ['before', 'note', 'style', 'them', 'moments', 'evidence', 'slang', 'avoid']);
  if (o.v !== 1) throw new Bad('v');
  oneOf(o.lang, 'lang', LANGS);
  oneOf(o.replyLang, 'replyLang', LANGS);
  oneOf(o.vibe, 'vibe', VIBES);
  text(object(o.incoming, 'incoming', ['text']).text, 'incoming.text', L.incoming);
  if (o.before !== undefined) {
    list(o.before, 'before', L.before, (x, at) => {
      const b = object(x, at, ['sender', 'text'], ['id', 'iso']);
      oneOf(b.sender, `${at}.sender`, ['you', 'them']);
      text(b.text, `${at}.text`, L.beforeText);
      if (b.id !== undefined) text(b.id, `${at}.id`, L.id);
      if (b.iso !== undefined) iso(b.iso, `${at}.iso`);
    });
  }
  if (o.note !== undefined) text(o.note, 'note', L.note);
  list(o.care, 'care', CARE_TOPICS.length, (x, at) => oneOf(x, at, CARE_TOPICS));
  if (o.style !== undefined) style(o.style);
  if (o.them !== undefined) {
    const t = object(o.them, 'them', ['messages', 'length', 'emoji', 'replyMedianMin', 'langs']);
    count(t.messages, 'them.messages');
    lengths(t.length, 'them.length');
    share(t.emoji, 'them.emoji');
    if (t.replyMedianMin !== null && !(typeof t.replyMedianMin === 'number' && t.replyMedianMin >= 0 && t.replyMedianMin <= 1440)) throw new Bad('them.replyMedianMin');
    shares(t.langs, 'them.langs', LANGS);
  }
  const ids = new Set<string>();
  if (o.moments !== undefined) {
    list(o.moments, 'moments', L.moments, (x, at) => {
      const m = object(x, at, ['id', 'iso', 'them', 'you', 'backMin']);
      uniqueId(m.id, `${at}.id`, ids);
      iso(m.iso, `${at}.iso`);
      text(m.them, `${at}.them`, L.momentText);
      text(m.you, `${at}.you`, L.momentText);
      if (m.backMin !== null) count(m.backMin, `${at}.backMin`);
    });
  }
  if (o.evidence !== undefined) {
    list(o.evidence, 'evidence', L.evidence, (x, at) => {
      const e = object(x, at, ['id', 'claim', 'n', 'of', 'low', 'high'], ['rest', 'minutes']);
      uniqueId(e.id, `${at}.id`, ids);
      oneOf(e.claim, `${at}.claim`, EVIDENCE_KEYS);
      const pair = (p: Obj, where: string): void => {
        count(p.n, `${where}.n`);
        count(p.of, `${where}.of`);
        if ((p.n as number) > (p.of as number)) throw new Bad(`${where}.n`);
      };
      pair(e, at);
      share(e.low, `${at}.low`);
      share(e.high, `${at}.high`);
      if ((e.low as number) > (e.high as number)) throw new Bad(`${at}.low`);
      const compares = (EVIDENCE_COMPARISONS as readonly unknown[]).includes(e.claim);
      if (compares !== (e.rest !== undefined)) throw new Bad(`${at}.rest`);
      if (e.rest !== undefined) pair(object(e.rest, `${at}.rest`, ['n', 'of']), `${at}.rest`);
      if (e.minutes !== undefined) count(e.minutes, `${at}.minutes`);
    });
  }
  if (o.slang !== undefined) {
    const s = object(o.slang, 'slang', ['date', 'entries']);
    if (typeof s.date !== 'string' || !/^\d{4}-\d{2}$/.test(s.date)) throw new Bad('slang.date');
    list(s.entries, 'slang.entries', L.slang, (x, at) => {
      const e = object(x, at, ['term', 'meaning']);
      text(e.term, `${at}.term`, L.slangText);
      text(e.meaning, `${at}.meaning`, L.slangText);
    });
  }
  if (o.avoid !== undefined) list(o.avoid, 'avoid', L.avoid, (x, at) => text(x, at, L.avoidText));
  return v as ReplyRequest;
}

/** Never throws, whatever it is given. */
export function validateReplyRequest(value: unknown): ReplyRequestCheck {
  try {
    return { ok: true, request: run(value) };
  } catch (e) {
    return e instanceof Bad ? { ok: false, where: e.where || 'request', tooLong: e.tooLong } : { ok: false, where: 'request', tooLong: false };
  }
}
