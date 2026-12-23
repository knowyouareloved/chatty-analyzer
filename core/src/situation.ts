// assessSituation: the stop coach. It runs before any request is built, on the device, and
// decides whether RUMU suggests a reply at all. "No", silence and disinterest are respected;
// anything that suggests somebody under 18 always stops; crisis language gets the crisis card.
//
// It matches words (situation-rules.ts) and counts messages. It cannot understand: it misses
// what no rule describes, and it stops on some harmless sentences. Both rates are measured in
// eval/README.md, "The stop coach". Where the two pull apart, the serious reasons (crisis,
// danger, minor) lean towards stopping and the others towards the plain meaning. Where no rule
// speaks, doubt.ts may ask the reader to read the message again.
import { doubtful } from './doubt';
import { choosePeople } from './people';
import type { Message } from './model';
import { remember } from './remember';
import { STOP_REASONS, type BeforeLine, type Situation, type StopReason } from './reply-types';
import { careOf, LOSS_TOPIC } from './safety';
import { NOTE_RULES, STOP_RULES, type StopRule } from './situation-rules';
import { emojiOf, laughOf } from './style';
import { INIT_GAP_H } from './stats';

// ---- One text --------------------------------------------------------------------------------

const MARKS = /[\u0300-\u036f]/g;
const foldPiece = (s: string): string => {
  const out = s.normalize('NFKC').toLowerCase().replace(/[’‘‛`´]/g, "'").replace(/[¿¡]/g, ' ');
  // Accents off, and only accents: the voicing marks of kana are other characters.
  return /[\u00c0-\u024f\u0300-\u036f]/.test(out) ? out.normalize('NFD').replace(MARKS, '').normalize('NFC') : out;
};
/** A letter written three times or more is written once: "soooo" and "so" are one word. */
const STRETCHED = /(\p{Script=Latin})\1{2,}/gu;

/** And of any other character no more than three in a row: "........" can mean nothing that
 *  "..." does not, and a pasted wall of them would keep the rules busy. Digits are left. */
const WALL = /([^\p{N}])\1{3,}/gsu;

/** The text the rules read. */
export function foldForRules(original: string): string {
  return foldPiece(original).replace(STRETCHED, '$1').replace(WALL, '$1$1$1');
}

/** The part of the original that a stretch of the folded text came from: the shortest
 *  beginnings whose folds reach the two ends, by halving. Only used for the words shown. */
function unfolded(original: string, start: number, end: number): string {
  const chars = [...original];
  /** How many characters it takes until the fold is at least this long. */
  const reach = (length: number): number => {
    let lo = 0;
    let hi = chars.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (foldForRules(chars.slice(0, mid).join('')).length >= length) hi = mid;
      else lo = mid + 1;
    }
    return lo;
  };
  const from = reach(start + 1) - 1;
  let to = reach(end);
  // A stretched letter at the end belongs to the word: "drunkkk".
  while (to < chars.length && (chars[to] as string).toLowerCase() === (chars[to - 1] as string).toLowerCase() && /\p{Script=Latin}/u.test(chars[to] as string)) to++;
  return from < 0 ? '' : chars.slice(from, to).join('').trim();
}

interface Hit {
  reason: StopReason;
  words: string;
  rule: StopRule;
  /** Smallest age the words can mean, for `minor`. */
  age: number;
}

const rank = (r: StopReason): number => STOP_REASONS.indexOf(r);
const NUMBER_WORDS: Record<string, number> = {
  eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
  trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, 十一: 11, 十二: 12, 十三: 13, 十四: 14, 十五: 15, 十六: 16, 十七: 17, 十: 10,
};
const NUMBER = new RegExp(`\\d+|${Object.keys(NUMBER_WORDS).sort((a, b) => b.length - a.length).join('|')}`);
/** The age a hit states; one less when it is about to be reached ("turning 16 next month"). */
function ageOf(words: string, rule: StopRule): number {
  if (rule.age !== undefined) return rule.age;
  const n = NUMBER.exec(words)?.[0];
  if (n === undefined) return 10;
  const age = NUMBER_WORDS[n] ?? Number(n);
  return /turn|next|be |cumpl|来月|来年|もうすぐ|なる/.test(words) ? age - 1 : age;
}

const LAUGHING = /[😂🤣😆😹😝😜😛]/u;
const laughing = (text: string): boolean => laughOf(text) !== null || emojiOf(text).some((e) => LAUGHING.test(e));

const JAPANESE = /[\u3040-\u30ff\u3400-\u9fff]/;
const LATIN = /[a-z]/;
/** The rules sorted by the script they can match, so that a message pays only for its own. */
const byScript = (rules: readonly StopRule[]): { ja: StopRule[]; latin: StopRule[] } => ({
  ja: rules.filter((r) => JAPANESE.test(r.re.source)), latin: rules.filter((r) => !JAPANESE.test(r.re.source)),
});
const STOP = byScript(STOP_RULES);
const NOTE = byScript(NOTE_RULES);

/** The same pattern for text without letters beyond a to z: classes of plain characters are tried
 *  about three times as fast as classes of all letters. Null when the pattern has something else. */
export function plainPattern(re: RegExp): RegExp | null {
  let inClass = false;
  const source = re.source.replace(/\\p\{(\w+)\}|\\[^p]|[[\]]/g, (m, name: string | undefined) => {
    if (m === '[') inClass = true;
    if (m === ']') inClass = false;
    if (name === undefined) return m;
    // The text is in lower case, so a capital letter is something it does not have.
    const plain = name === 'L' ? 'a-z' : name === 'N' ? '0-9' : name === 'Lu' && !inClass ? '(?!)' : null;
    return plain === null ? m : inClass || name === 'Lu' ? plain : `[${plain}]`;
  });
  return /\\[pPu]|[^\x00-\uffff]/.test(source) ? null : new RegExp(source);
}
const PLAIN = new Map<StopRule, RegExp | null>();
const plainOf = (rule: StopRule): RegExp | null => {
  let re = PLAIN.get(rule);
  if (re === undefined) PLAIN.set(rule, (re = plainPattern(rule.re)));
  return re;
};
/** The text with every sign outside ASCII (an emoji, a dash) as one neutral sign, or null when
 *  it has letters or digits that plainPattern does not know. */
const plainText = (folded: string): string | null => {
  if (/^[\x00-\x7f]*$/.test(folded)) return folded;
  return /(?![\x00-\x7f])[\p{L}\p{N}]/u.test(folded) || !/^[\x00-\x7f\p{So}\p{Mn}\p{Cf}\p{Sk}…]*$/u.test(folded) ? null : folded.replace(/[^\x00-\x7f…]/gu, '\u25a1');
};

/** Every reason a text gives to stop, the most serious first; one hit per reason. `only` leaves
 *  out the rules for other reasons. */
export function stopsOf(text: string, kind: 'message' | 'note' = 'message', only?: ReadonlySet<StopReason>): Hit[] {
  const folded = foldForRules(text);
  const sorted = kind === 'message' ? STOP : NOTE;
  const rules = [...(LATIN.test(folded) ? sorted.latin : []), ...(JAPANESE.test(folded) ? sorted.ja : [])];
  const hits = new Map<StopReason, Hit>();
  const plain = plainText(folded);
  let laughs: boolean | undefined;
  for (const rule of rules) {
    if (only !== undefined && !only.has(rule.reason)) continue;
    if (hits.has(rule.reason) && rule.reason !== 'minor') continue;
    if (plain !== null && plainOf(rule)?.test(plain) === false) continue;
    const m = rule.re.exec(folded);
    if (m === null) continue;
    if (rule.unlessLaughing && (laughs ??= laughing(text))) continue;
    if (kind === 'note' && negated(folded, m.index, m.index + m[0].length)) continue;
    const hit = { reason: rule.reason, words: unfolded(text, m.index, m.index + m[0].length), rule, age: rule.reason === 'minor' ? ageOf(m[0], rule) : 0 };
    const had = hits.get(rule.reason);
    if (had === undefined || hit.age < had.age) hits.set(rule.reason, hit);
  }
  return [...hits.values()].sort((a, b) => rank(a.reason) - rank(b.reason));
}

/** "I don't want to pressure her" asks for the opposite of pressure. */
function negated(folded: string, index: number, end: number): boolean {
  const before = folded.slice(Math.max(0, index - 28), index);
  if (/(?:^|[^\p{L}])(?:don't|dont|do not|not|never|without|no quiero|no|sin|nunca)(?: \p{L}+){0,3} ?$/u.test(before)) return true;
  return /^.{0,3}(?:たくない|ないように|ないで|たいわけ(?:じゃ|では)ない)/u.test(folded.slice(end));
}

// ---- The chat --------------------------------------------------------------------------------

const DAY = 86_400_000;
const YEAR = 365.25 * DAY;
/** Crisis, danger and a wish for space count for this many days before now. */
const RECENT_DAYS = 14;
/** A no ends when the other person came back to the talk: this many later days, this many messages. */
const CAME_BACK_DAYS = 3;
const CAME_BACK_MESSAGES = 10;

/** A bare no, and what it answers: something the reader asked them to do together. */
const BARE_NO = /^(?:(?:um+|uh+|hm+|er+|oh|sorry|ay|uy|pues|mm+|perdon|lo siento|ごめん|うーん|えっと|え)[\s,.…、]*)?(?:no+|nope|nah|no thanks|no thank you|no gracias|que no|mejor no|para nada|i'd rather not|id rather not|i dont think so|i don't think so|not really|無理|むり|やだ|いや|嫌|だめ|ダメ|いいえ|ごめん(?:なさい)?|遠慮(?:しとく|します)|やめとく|結構です)[\s.,!。！、]*(?:sorry|thanks|gracias|lo siento|perdon|ごめん(?:ね|なさい)?)?[\s.!。！]*$/u;
const INVITATION = new RegExp([
  "(?<![\\p{L}])(?:wanna|want to|would you|will you|can i|could i|can we|could we|shall we|lets|let's|how about|up for|free (?:to|for|on|tonight|tomorrow)|come over|go out|date|dinner|drinks?|kiss|see you|pics?|photo|number|sleep over|stay over)(?![\\p{L}])",
  '(?<![\\p{L}])(?:quieres|quisieras|te apetece|puedo|podemos|vamos|salimos|quedamos|nos vemos|te gustaria|ven a|cenamos|una cita|beso|foto|tu numero|te vienes)(?![\\p{L}])',
  '(?:ない？|ませんか|行こう|会(?:おう|える|いたい|えない|わない)|どう？|デート|付き合|ご飯|飲み|うち(?:に)?来|泊ま|写真|キス|教えて|電話)',
].join('|'), 'u');
const asks = (text: string): boolean => {
  const t = foldForRules(text);
  return INVITATION.test(t) && /[?？]|(?:ない|ませんか|よ?う)$|let'?s|vamos|ven a|come over|(?:^|[.,!] ?)(?:hey |so |ok |oye |bueno )?(?:can|could|wanna|want to|will you|would you|do you want|shall|quieres|puedo|podemos|te apetece|quedamos|salimos)(?![\p{L}])/u.test(t);
};

const PUT_OFF = new RegExp([
  "(?<![\\p{L}'])(?:can't|cant|cannot|busy|maybe (?:another|some other|next) (?:time|day|week)|another time|some other time|not (?:tonight|today|this week(?:end)?)|rain ?check|not sure|we'll see|well see|i'll let you know|ill let you know|have plans|got plans|too tired|not feeling it|something came up|maybe later|not really up for)(?![\\p{L}])",
  '(?<![\\p{L}])(?:no puedo|ocupad[oa]|liad[oa]|otro dia|en otra ocasion|hoy no|esta semana no|este finde no|no se si|ya veremos|ya te (?:aviso|digo)|tengo planes|muy cansad[oa]|me surgio algo|quiza(?:s)? (?:otro|luego)|a ver si)(?![\\p{L}])',
  '(?:忙し|無理(?:かも|そう|だ)|また今度|また(?:別の|違う)日|予定(?:が)?(?:ある|入っ)|行けない|行けなさそう|行けそうにない|難しい(?:かも|かな|です)|厳しい(?:かも|かな|です)|わからない(?:な|けど)|考えとく|考えておく|疲れてて|今日は(?:ちょっと|やめ)|都合(?:が)?(?:悪|つかな))',
].join('|'), 'u');
const OTHER_TIME = new RegExp([
  "(?<![\\p{L}])(?:how about|what about|but (?:i can|i'm free|im free|on|tomorrow|saturday|sunday|next)|instead|(?:mon|tues|wednes|thurs|fri|satur|sun)day|tomorrow|next week works|are you free|does .{1,20} work)(?![\\p{L}])",
  '(?<![\\p{L}])(?:que tal|y si|mejor el|pero el|pero manana|(?:el|este) (?:lunes|martes|miercoles|jueves|viernes|sabado|domingo)|manana (?:si|puedo|te va)|te va bien|puedes el)(?![\\p{L}])',
  '(?:[月火水木金土日]曜?(?:は|なら|に|か|の夜)|明日(?:は|なら)|明後日|来週(?:なら|は(?:どう|空いて))|代わりに|他の日(?:は|なら)|いつ(?:が|なら)(?:いい|空いて))',
].join('|'), 'u');
const ACCEPT = /(?<![\p{L}])(?:yes+|yeah|yep|sure|sounds good|i'd love to|id love to|deal|see you (?:there|at|then)|si+|vale|claro|perfecto|me encantaria|alli estare|dale)(?![\p{L}])|行く(?:！|!|$|よ|ね)|行きたい|いいね|いいよ|もちろん|楽しみ/u;
/** Put off this often in a row without another time, over at least a day: a slow no. */
const FADING_TIMES = 3;
const FADING_DAYS = 30;

interface Chat {
  you: string;
  them: string;
  /** Text messages of the two, in order, with their place in the chat. */
  lines: { m: Message; i: number; mine: boolean }[];
}

function readChat(messages: readonly Message[], me: string): Chat | null {
  let people: { A: string; B: string };
  try {
    people = choosePeople(messages, me);
  } catch {
    return null; // one person or none: there is no talk to read
  }
  const you = people.B;
  const them = people.A;
  const lines: Chat['lines'] = [];
  messages.forEach((m, i) => {
    if (m.sender === you || m.sender === them) lines.push({ m, i, mine: m.sender === you });
  });
  return { you, them, lines };
}

const dayOf = (m: Message): string => m.iso.slice(0, 10);

const ALWAYS: readonly StopReason[] = ['minor'];
const SERIOUS: readonly StopReason[] = ['crisis', 'danger'];
const REFUSALS: readonly StopReason[] = ['said-no', 'uncomfortable'];

/** Every message of the two that says an age under 18, by its place in the list. The one thing
 *  that is looked for in the whole chat, so it is looked for once. */
const agesIn = (messages: readonly Message[], chat: Chat): ReadonlyMap<number, Hit[]> => remember(messages, `ages of ${chat.you} and ${chat.them}`, () => {
  const only = new Set(ALWAYS);
  const seen = new Map<string, Hit[]>(); // chats repeat themselves
  const out = new Map<number, Hit[]>();
  for (const { m, i } of chat.lines) {
    if (m.kind !== 'text') continue;
    let hits = seen.get(m.text);
    if (hits === undefined) seen.set(m.text, (hits = stopsOf(m.text, 'message', only)));
    if (hits.length > 0) out.set(i, hits);
  }
  return out;
});

/** Reasons already written down in the chat that still hold at `now`. */
function fromChat(messages: readonly Message[], chat: Chat, now: number): Situation | null {
  const ages = agesIn(messages, chat);
  let best: { hit: Hit; line: Chat['lines'][number] } | null = null;
  // Walk back once, keeping what the other person wrote later than the line being read, and
  // look at each line only for the reasons that could still hold there.
  let laterMessages = 0;
  const laterDays = new Set<string>();
  const wanted = new Map<string, ReadonlySet<StopReason>>();
  for (let k = chat.lines.length - 1; k >= 0; k--) {
    const line = chat.lines[k] as Chat['lines'][number];
    const { m, mine } = line;
    if (m.kind === 'text') {
      const age = (now - m.ts) / DAY;
      const back = laterDays.size - (laterDays.has(dayOf(m)) ? 1 : 0) >= CAME_BACK_DAYS;
      // The reader's own no is theirs to change, and drink wears off.
      const serious = age <= RECENT_DAYS;
      const refusal = !mine && !(back && laterMessages >= CAME_BACK_MESSAGES);
      const space = !mine && age <= RECENT_DAYS && !back;
      const key = `${serious}${refusal}${space}`;
      let only = wanted.get(key);
      if (only === undefined) wanted.set(key, (only = new Set([...(serious ? SERIOUS : []), ...(refusal ? REFUSALS : []), ...(space ? (['needs-space'] as const) : [])])));
      for (const hit of [...(ages.get(line.i) ?? []), ...(only.size > 0 ? stopsOf(m.text, 'message', only) : [])]) {
        // An age that was said is moved forward by the full years since.
        if (hit.reason === 'minor' && hit.age + Math.max(0, Math.floor((now - m.ts) / YEAR)) >= 18) continue;
        if (best === null || rank(hit.reason) < rank(best.hit.reason)) best = { hit, line };
      }
    }
    if (!mine) {
      laterMessages++;
      laterDays.add(dayOf(m));
    }
  }
  if (best === null) return null;
  const { hit, line } = best;
  return { stop: true, reason: hit.reason, where: 'chat', ...spoken(hit), message: { id: `m${line.i}`, iso: line.m.iso, sender: line.mine ? 'you' : 'them' }, care: [] };
}

/** The words of a hit, for the reasons that quote them. */
const spoken = (hit: Hit): { words?: string } => (hit.reason === 'crisis' || hit.reason === 'danger' || hit.words === '' ? {} : { words: hit.words });

/** The reader's messages since the other person last wrote: how many tries (messages less than
 *  four hours apart are one), how many messages, how many whole days from the first to the end. */
function unanswered(chat: Chat): { tries: number; n: number; days: number; asOf: string } | null {
  const { lines } = chat;
  let k = lines.length;
  while (k > 0 && (lines[k - 1] as Chat['lines'][number]).mine) k--;
  const mine = lines.slice(k);
  if (mine.length === 0) return null;
  const first = (mine[0] as Chat['lines'][number]).m;
  const last = (mine[mine.length - 1] as Chat['lines'][number]).m;
  let tries = 1;
  for (let j = 1; j < mine.length; j++) if ((mine[j] as Chat['lines'][number]).m.ts - (mine[j - 1] as Chat['lines'][number]).m.ts > INIT_GAP_H * 3_600_000) tries++;
  return { tries, n: mine.length, days: Math.max(0, Math.floor((last.ts - first.ts) / DAY)), asOf: last.iso };
}

/** Times in a row the other person put off what the reader proposed, newest last. */
function putOff(chat: Chat, incoming: string | null, now: number): { n: number; days: number } {
  let times: number[] = [];
  let asked = false;
  const answer = (text: string, ts: number): void => {
    const t = foldForRules(text);
    if (PUT_OFF.test(t)) {
      if (OTHER_TIME.test(t)) times = [];
      else if (asked) times.push(ts);
      asked = false;
    } else if (asked && ACCEPT.test(t)) {
      times = [];
      asked = false;
    } else if (!asked && asks(text)) times = []; // they proposed something themselves
  };
  for (const { m, mine } of chat.lines) {
    if (m.kind !== 'text' || now - m.ts > FADING_DAYS * DAY) continue;
    if (mine) asked = asks(m.text) || asked;
    else answer(m.text, m.ts);
  }
  if (incoming !== null) answer(incoming, Math.max(now, chat.lines.at(-1)?.m.ts ?? now));
  const first = times[0];
  return { n: times.length, days: first === undefined ? 0 : Math.floor(((times.at(-1) as number) - first) / DAY) };
}

// ---- The whole situation --------------------------------------------------------------------

export interface SituationOptions {
  /** The reader's name in the chat. Needed for everything that is read from the chat. */
  me?: string;
  /** The lines just before, when they do not come from the chat (a screenshot). */
  before?: readonly BeforeLine[];
  note?: string;
  /** Wall clock now, in the convention of Message.ts. Default: the end of the chat. */
  now?: number;
}

/** Should there be a reply at all? `incoming` is the message to answer, or null for "they have
 *  not answered". Works without a chat (no messages). Never throws. */
export function assessSituation(messages: readonly Message[], incoming: string | null, opts: SituationOptions = {}): Situation {
  const before = opts.before ?? [];
  const careNames = careOf([incoming ?? '', opts.note ?? '', ...before.map((b) => b.text)]);

  const found: Situation[] = [];
  const add = (hit: Hit, where: Situation['where'], line?: BeforeLine): void => {
    // A line that is in the chat is shown with its date, like anything else found there.
    const inChat = line?.id !== undefined && line.iso !== undefined ? { where: 'chat' as const, message: { id: line.id, iso: line.iso, sender: line.sender } } : { where };
    found.push({ stop: true, reason: hit.reason, ...inChat, ...spoken(hit), care: careNames });
  };
  if (incoming !== null) {
    for (const hit of stopsOf(incoming)) add(hit, 'incoming');
    // "no" on its own is a refusal when it answers an invitation.
    const last = [...before].reverse().find((b) => b.sender === 'you')?.text;
    if (last !== undefined && before.at(-1)?.sender === 'you' && BARE_NO.test(foldForRules(incoming).trim()) && asks(last)) {
      found.push({ stop: true, reason: 'said-no', where: 'incoming', words: incoming.trim(), care: careNames });
    }
  }
  for (const b of before) {
    for (const hit of stopsOf(b.text)) if (b.sender === 'them' || hit.reason === 'crisis' || hit.reason === 'danger' || hit.reason === 'minor') add(hit, 'before', b);
  }
  if (opts.note !== undefined) {
    for (const hit of stopsOf(opts.note)) if (hit.reason === 'crisis' || hit.reason === 'danger' || hit.reason === 'minor') add(hit, 'note');
    for (const hit of stopsOf(opts.note, 'note')) add(hit, 'note');
  }

  const chat = opts.me === undefined || messages.length === 0 ? null : readChat(messages, opts.me);
  if (chat !== null) {
    const now = Math.max(opts.now ?? -Infinity, chat.lines.at(-1)?.m.ts ?? 0);
    const held = fromChat(messages, chat, now);
    if (held !== null) found.push({ ...held, care: careNames });
    if (incoming === null) {
      const u = unanswered(chat);
      if (u !== null && (u.tries >= 3 || (u.tries >= 2 && u.days >= 2))) found.push({ stop: true, reason: 'silence', where: 'chat', count: { n: u.n, days: u.days }, asOf: u.asOf, care: careNames });
    }
    const faded = putOff(chat, incoming, now);
    if (faded.n >= FADING_TIMES && faded.days >= 1) found.push({ stop: true, reason: 'fading', where: 'chat', count: faded, care: careNames });
  }
  // The most serious first; of equals, the one closest to the question (they were added so).
  found.sort((a, b) => rank(a.reason as StopReason) - rank(b.reason as StopReason));
  // News of a loss is no riddle: the reply is sober already, and the question would be tactless.
  return found[0] ?? { stop: false, care: careNames, ...(incoming !== null && !careNames.includes(LOSS_TOPIC) && doubtful(incoming) ? { doubt: true as const } : {}) };
}
