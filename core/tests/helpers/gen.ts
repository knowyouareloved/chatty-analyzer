// Seeded random chats for the property tests, and the code that writes them out in every
// export format the core reads. Everything is derived from the seed, so a failing case can be
// reproduced from the seed printed in the test name.
import type { Message } from '../../src/index';
import { classifyLine } from '../../src/line';
import { classify } from '../../src/whatsapp';

/** mulberry32: a small, fast, well-distributed 32-bit generator. */
export function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Rand {
  below(n: number): number;
  pick<T>(items: readonly T[]): T;
  chance(p: number): boolean;
}

export function rand(seed: number): Rand {
  const next = prng(seed);
  const below = (n: number): number => Math.floor(next() * n);
  return { below, pick: (items) => items[below(items.length)] as never, chance: (p) => next() < p };
}

const WORDS = ['hey', 'ok', 'sorry', 'i love you', 'te quiero', 'jajaja', 'goodnight', 'pasta', 'mañana', 'perdón', '¿dónde estás?', 'lol',
  '😀', '🥺🥺', '❤️', '👩‍👩‍👧', '𝓱𝓲', 'cafe\u0301', 'おはよう', '大好き', 'ごめん', '映画', 'a:b', 'x: y', '1/2/24', '[ok]', '- dash', '"quoted"',
  'it\'s', 'tab\there', '\u200emark', '\u202eoverride', 'שלום', 'مرحبا', '<Media omitted>', 'image omitted', 'Voice call, 12 min',
  'This message was deleted', '[スタンプ]', '☎ 通話時間 3:21', '12:34', '20:52 - not a header', '(09/11/2024)', '::', ' ', '"unclosed', 'say "x'];
const NAMES = ['Ana', 'Ben', 'Lucía Fernández', 'さくら', 'Jo 🌸', 'Zoë 𝒵', 'O\'Neil', 'Re\u0301mi', 'X Æ A-12', '山田 太郎'];

/** A sentence of random words; never empty at the ends so trimming cannot change it. */
function sentence(r: Rand): string {
  const n = 1 + r.below(6);
  const parts: string[] = [];
  for (let i = 0; i < n; i++) parts.push(r.pick(WORDS));
  return parts.join(' ').trim() || 'ok';
}

export interface GenOptions {
  count: number;
  /** Keep seconds at :00 (formats without seconds cannot carry them). */
  minutePrecision?: boolean;
  /** Probability that a message has more than one line. */
  multiLine?: number;
  people?: number;
}

const pad = (n: number, w = 2): string => String(n).padStart(w, '0');

/** Random messages in time order. `kind` is left as 'text'; each renderer says what kind the
 *  reader should see for its format. */
export function genMessages(seed: number, opts: GenOptions): Message[] {
  const r = rand(seed);
  const names = [...NAMES].sort(() => r.below(3) - 1).slice(0, opts.people ?? 2);
  let t = Date.UTC(2023 + r.below(3), r.below(12), 1 + r.below(28), r.below(24), r.below(60), r.below(60));
  const out: Message[] = [];
  for (let i = 0; i < opts.count; i++) {
    t += 1000 * (1 + r.below(r.pick([30, 120, 3600, 86400, 86400 * 20])));
    if (opts.minutePrecision) t -= t % 60000;
    const d = new Date(t);
    const iso = `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
    let text = sentence(r);
    if (r.chance(opts.multiLine ?? 0.2)) {
      const extra = 1 + r.below(4);
      for (let j = 0; j < extra; j++) text += '\n' + (r.chance(0.15) ? '' : (r.chance(0.3) ? '  ' : '') + sentence(r));
      text += '\n' + sentence(r); // never end on an empty line: a trailing blank line belongs to no message
    }
    out.push({ ts: t, iso, sender: r.pick(names), text, kind: 'text' });
  }
  return out;
}

export type WhatsAppStyle = 'ios' | 'ios-us' | 'android' | 'android-ampm' | 'android-us';

function parts(m: Message) {
  const [date, time] = m.iso.split('T') as [string, string];
  const [y, mo, d] = date.split('-').map(Number) as [number, number, number];
  const [h, mi, s] = time.split(':').map(Number) as [number, number, number];
  return { y, mo, d, h, mi, s, h12: h % 12 || 12, ap: h < 12 ? 'AM' : 'PM' };
}

/** One WhatsApp header in the given style. */
export function whatsAppStamp(m: Message, style: WhatsAppStyle): string {
  const p = parts(m);
  switch (style) {
    case 'ios': return `[${pad(p.d)}/${pad(p.mo)}/${p.y}, ${pad(p.h)}:${pad(p.mi)}:${pad(p.s)}] `;
    case 'ios-us': return `[${p.mo}/${p.d}/${pad(p.y % 100)}, ${p.h12}:${pad(p.mi)}:${pad(p.s)} ${p.ap}] `;
    case 'android': return `${pad(p.d)}/${pad(p.mo)}/${p.y}, ${pad(p.h)}:${pad(p.mi)} - `;
    case 'android-ampm': return `${p.d}/${p.mo}/${pad(p.y % 100)}, ${p.h12}:${pad(p.mi)}\u202f${p.ap} - `;
    case 'android-us': return `${p.mo}/${p.d}/${pad(p.y % 100)}, ${p.h12}:${pad(p.mi)} ${p.ap.toLowerCase()} - `;
  }
}

export const STYLES: readonly { style: WhatsAppStyle; dateOrder: 'dmy' | 'mdy'; minutePrecision: boolean }[] = [
  { style: 'ios', dateOrder: 'dmy', minutePrecision: false },
  { style: 'ios-us', dateOrder: 'mdy', minutePrecision: false },
  { style: 'android', dateOrder: 'dmy', minutePrecision: true },
  { style: 'android-ampm', dateOrder: 'dmy', minutePrecision: true },
  { style: 'android-us', dateOrder: 'mdy', minutePrecision: true },
];

/** The export text for these messages, one string per message (header + text). */
export function renderWhatsAppBlocks(messages: readonly Message[], style: WhatsAppStyle): string[] {
  return messages.map((m) => `${whatsAppStamp(m, style)}${m.sender}: ${m.text}`);
}

export function renderWhatsApp(messages: readonly Message[], style: WhatsAppStyle, eol = '\n'): string {
  return renderWhatsAppBlocks(messages, style).map((b) => b.replaceAll('\n', eol) + eol).join('');
}

/** What the reader should return for a rendered WhatsApp chat. */
export function expectedWhatsApp(messages: readonly Message[]): Message[] {
  return messages.map((m) => ({ ...m, kind: classify(m.text) }));
}

const WEEK_JA = '日月火水木金土';
const WEEK_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** A LINE export in Japanese (year-first dates, 24-hour) or English (weekday first, 12-hour). */
export function renderLine(messages: readonly Message[], lang: 'ja' | 'en', eol = '\n'): string {
  const out: string[] = lang === 'ja' ? ['[LINE] 相手とのトーク履歴', '保存日時：2025/01/01 00:00', ''] : ['[LINE] Chat history with Them', 'Saved on: 01/01/2025, 12:00 AM', ''];
  let day = '';
  for (const m of messages) {
    const p = parts(m);
    if (m.iso.slice(0, 10) !== day) {
      if (day !== '') out.push('');
      day = m.iso.slice(0, 10);
      const wd = new Date(m.ts).getUTCDay();
      out.push(lang === 'ja' ? `${p.y}/${pad(p.mo)}/${pad(p.d)}(${WEEK_JA[wd]})` : `${WEEK_EN[wd]}, ${pad(p.mo)}/${pad(p.d)}/${p.y}`);
    }
    const time = lang === 'ja' ? `${pad(p.h)}:${pad(p.mi)}` : `${p.h12}:${pad(p.mi)} ${p.ap}`;
    const text = m.text.includes('\n') ? `"${m.text.replaceAll('"', '""')}"` : m.text;
    out.push(`${time}\t${m.sender}\t${text}`);
  }
  return out.map((l) => l.replaceAll('\n', eol) + eol).join('');
}

export function expectedLine(messages: readonly Message[]): Message[] {
  return messages.map((m) => ({ ...m, kind: classifyLine(m.text) }));
}
