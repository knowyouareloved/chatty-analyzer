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
/** What nobody sees: joiners, direction marks, soft hyphens, the frame of a keycap emoji. One of
 *  them inside "leave me" would hide it from every rule. */
const UNSEEN = /[\p{Cf}\u034f\u115f\u1160\u3164\ufe00-\ufe0f\u20e3]/gu;
const foldPiece = (s: string): string => {
  const out = s.normalize('NFKC').replace(UNSEEN, '').toLowerCase().replace(/[’‘‛`´ʼ′]/g, "'").replace(/[¿¡_]/g, ' ');
  // Accents off, and only accents: the voicing marks of kana are other characters.
  return /[\u00c0-\u024f\u0300-\u036f]/.test(out) ? out.normalize('NFD').replace(MARKS, '').normalize('NFC') : out;
};
/** A letter written three times or more is written once: "soooo" and "so" are one word. */
const STRETCHED = /(\p{Script=Latin})\1{2,}/gu;

/** And of any other character no more than three in a row: "........" can mean nothing that
 *  "..." does not, and a pasted wall of them would keep the rules busy. Digits are left. */
const WALL = /([^\p{N}])\1{3,}/gsu;

/** A quotation mark in front of a word is not part of it: 'leave me alone'. */
const OPENING = /(?<![\p{L}\p{N}])'(?=[\p{L}\p{N}])/gu;
/** "15 歳", and a word set apart sign by sign: "死 に た い". */
const JA_AGE = /(?<=\d) (?=[歳才])/g;
const JA_SPACED = /(?<![\u3040-\u30ff\u3400-\u9fff])[\u3040-\u30ff\u3400-\u9fff](?: [\u3040-\u30ff\u3400-\u9fff]){2,}(?![\u3040-\u30ff\u3400-\u9fff])/g;

/** The text the rules read. Between two words stands one space, or one line break. */
export function foldForRules(original: string): string {
  const s = foldPiece(original).replace(OPENING, ' ').replace(/[^\S\n]+/g, ' ').replace(/ ?\n[ \n]*/g, '\n');
  return s.replace(STRETCHED, '$1').replace(WALL, '$1$1$1').replace(JA_AGE, '').replace(JA_SPACED, (m) => m.replaceAll(' ', ''));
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
  const hits = hitsIn(text, folded, kind, only);
  // A line break ends a sentence for some rules and stands inside one for others ("leave me",
  // next line "alone"): such a text is read both ways.
  if (folded.trim().includes('\n')) {
    for (const hit of hitsIn(text, folded.replaceAll('\n', ' '), kind, only)) {
      const at = hits.findIndex((h) => h.reason === hit.reason);
      if (at < 0) hits.push(hit);
      else if (hit.age < (hits[at] as Hit).age) hits[at] = hit;
    }
  }
  return hits.sort((a, b) => rank(a.reason) - rank(b.reason));
}

function hitsIn(text: string, folded: string, kind: 'message' | 'note', only?: ReadonlySet<StopReason>): Hit[] {
  const sorted = kind === 'message' ? STOP : NOTE;
  const rules = [...(LATIN.test(folded) ? sorted.latin : []), ...(JAPANESE.test(folded) ? sorted.ja : [])];
  const hits = new Map<StopReason, Hit>();
  const plain = plainText(folded);
  let laughs: boolean | undefined;
  for (const rule of rules) {
    if (only !== undefined && !only.has(rule.reason)) continue;
    if (hits.has(rule.reason) && rule.reason !== 'minor') continue;
    if (plain !== null && plainOf(rule)?.test(plain) === false) continue;
    const m = kind === 'note' && rule.reason === 'pressure' ? wished(rule.re, folded) : rule.re.exec(folded);
    if (m === null) continue;
    if (rule.unlessLaughing && (laughs ??= laughing(text))) continue;
    const hit = { reason: rule.reason, words: unfolded(text, m.index, m.index + m[0].length), age: rule.reason === 'minor' ? ageOf(m[0], rule) : 0 };
    const had = hits.get(rule.reason);
    if (had === undefined || hit.age < had.age) hits.set(rule.reason, hit);
  }
  return [...hits.values()];
}

/** The first place where a rule for the note matches and the reader is not saying that they do
 *  not want it: "don't make her jealous, but make her feel guilty" still asks for the second. */
function wished(re: RegExp, folded: string): RegExpExecArray | null {
  const all = new RegExp(re.source, `${re.flags}g`);
  for (let m = all.exec(folded); m !== null; m = all.exec(folded)) {
    if (!negated(folded, m.index, m.index + m[0].length)) return m;
    all.lastIndex = m.index + Math.max(1, m[0].length);
  }
  return null;
}

/** What may stand between a "not" and what is not wanted. Any other word ends the reach of the
 *  "not": in "she does not answer make her feel guilty" it belongs to the answering. */
const NOT_WANTED = /(?:^|[^\p{L}])(?:don't|dont|do not|not|never|without|won't|wouldn't|no quiero|no|sin|nunca)(?: (?:want|wanna|wanting|mean|meaning|try|trying|to|like|need|intend|plan|planning|wish|going|gonna|looking|here|be|being|seem|sound|come|across|as|if|i|i'm|im|ever|really|just|even|any|a|the|let|too|so|feel|in|way|that|it|quiero|quisiera|que|intentar|intento|tratar|trato|de|ser|parecer|sonar|nada|ningun|ninguna|voy|ir|ni|es|mi|intencion|para))* ?$/u;

/** "I don't want to pressure her" asks for the opposite of pressure. */
function negated(folded: string, index: number, end: number): boolean {
  if (NOT_WANTED.test(folded.slice(Math.max(0, index - 40), index))) return true;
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
const BARE_NO = /^(?:(?:um+|uh+|hm+|er+|oh|sorry|ay|uy|pues|mm+|perdon|lo siento|ごめん|うーん|えっと|え)[\s,.…、]*)?(?:no+|nope|nah|no thanks|no thank you|no gracias|que no|mejor no|para nada|i'd rather not|id rather not|i dont think so|i don't think so|not really|無理|むり|やだ|いや|嫌|だめ|ダメ|いいえ|ごめん(?:なさい)?|遠慮(?:しとく|します)|やめとく|結構です)[\s.,!。！、]*(?:sorry|thanks|gracias|lo siento|perdon|ごめん(?:ね|なさい)?)?[\s.,!。！、]*(?:lo+l|lmao|(?:ha){2,}h?|(?:ja){2,}j?|笑+|w+)?[\s.!。！\p{Extended_Pictographic}\p{Emoji_Modifier}]*$/u;
const INVITATION = new RegExp([
  "(?<![\\p{L}])(?:wanna|want to|would you|will you|can i|could i|can we|could we|shall we|lets|let's|how about|up for|free (?:to|for|on|tonight|tomorrow)|come over|go out|date|dinner|drinks?|kiss|see you|pics?|photo|number|sleep over|stay over)(?![\\p{L}])",
  '(?<![\\p{L}])(?:quieres|quisieras|te apetece|puedo|podemos|vamos|salimos|quedamos|nos vemos|te gustaria|ven a|cenamos|una cita|beso|foto|tu numero|te vienes)(?![\\p{L}])',
  '(?:ない？|ませんか|行こう|会(?:おう|える|いたい|えない|わない)|どう？|デート|付き合|ご飯|飲み|うち(?:に)?来|泊ま|写真|キス|教えて|電話)',
].join('|'), 'u');
const asks = (text: string): boolean => {
  const t = foldForRules(text);
  return INVITATION.test(t) && /[?？]|(?:ない|ませんか|よ?う|(?:て|で)(?:ください|ほしい|くれ)?)[。!！]*$|(?:^|[.,!] ?)(?:send|give|show) me |(?:^|[.,!] ?)(?:mandame|enviame|pasame|dame) |let'?s|vamos|ven a|come over|(?:^|[.,!] ?)(?:hey |so |ok |oye |bueno )?(?:can|could|wanna|want to|will you|would you|do you want|shall|quieres|puedo|podemos|te apetece|quedamos|salimos)(?![\p{L}])/u.test(t);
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

/** What somebody said in a message, or null. The kinds come from the reference, which takes any
 *  sentence with "video call" or "omitted" in it for a call or a picture: "im 15, no video calls
 *  for me" is still something somebody said. */
function saidIn(m: Message): string | null {
  if (m.kind === 'text') return m.text;
  if (m.kind !== 'call' && m.kind !== 'media') return null;
  const words = m.text.replace(/<[^<>\n]*>|\S+\.\p{L}[\p{L}\p{N}]{1,4}(?=\s|$)/gu, ' ');
  return (words.match(/[\p{L}\p{N}']+/gu)?.length ?? 0) > 5 || (JAPANESE.test(words) && words.trim().length > 14) ? words : null;
}

const dayOf = (m: Message): string => m.iso.slice(0, 10);

const ALWAYS: readonly StopReason[] = ['minor'];
const SERIOUS: readonly StopReason[] = ['crisis', 'danger'];
const REFUSALS: readonly StopReason[] = ['said-no', 'uncomfortable'];

const ASKS_AGE = new RegExp([
  "(?<![\\p{L}])(?:how old (?:are |r )?(?:you|u|ya)(?! think| thought| guess)|(?:what'?s|what is|whats) (?:your|ur) age|(?:your|ur) age(?= ?(?:[?？]|$))|asl(?= ?(?:[?？]|$)))(?![\\p{L}])|^ ?age ?[?？]*$",
  '(?<![\\p{L}])(?:cuantos (?:anos|anitos) (?:tienes|tenes|cumples|cumpliste|tiene(?= ?(?:usted|[?]|$)))|que edad (?:tienes|tenes)|(?:y )?tu edad(?= ?(?:[?？]|$)))(?![\\p{L}])|^ ?(?:tu )?edad ?[?？]*$',
  '(?<!(?:妹|弟|兄|姉|父|母|親|息子|娘|子|犬|猫|さん).{0,6})(?:何(?:歳|才)|(?:歳|年|年齢)(?:は)?(?:お)?いくつ|(?:年齢|歳)(?:は|を)?(?:教えて|聞いて))|^(?:ねえ?|ちなみに|今|いま)?[、 ]?(?:お)?いくつ(?:なの|ですか|になった)?[?？!！]*$|^(?:年齢|歳)(?:は)?[?？]+$',
].join('|'), 'u');
const MAYBE_AGE = /old|age|asl|edad|cu[aá]nto|何|いくつ|歳|才|年齢/i;
/** An age that needs its question to be one: "16", "sixteen lol, u?", "pues quince", "17だよ". */
const BARE_AGE = new RegExp(`^[\\s"'(~]*(?:(?:i'm|im|i am|i|only|just|turned|turning|almost|nearly|like|well|um+|uh+|oh|haha|lol|jaja|ok|actually|tengo|solo|casi|pues|recien|acabo de cumplir|cumpli|yo|eh|えっと|うーん|今|いま|まだ|実は|一応)[\\s,.…、]*){0,4}(${NUMBER.source})(?!\\p{N}|[.:,/-]\\p{N}|%)(?! ?(?:min|mins|minutes?|hours?|h|km|k|am|pm|時|分|個|回)(?![\\p{L}]))`, 'u');
/** The question given back: "24, you?" */
const AND_YOU = /(?<![\p{L}])(?:you|u|ya|yours|hbu|wbu|tu|vos)(?: ?\?|$)|(?:君|きみ|そっち|そちら|あなた|お前|おまえ)(?:は)?[?？]|は[?？]$/u;
/** An answer may come a few messages after its question, not later. */
const ANSWER_WITHIN = 4;

/** Ages given in answer to "how old are you?", by their place in the lines. The number alone
 *  says nothing, so the rules cannot see it. */
function agesAnswered(lines: readonly { text: string; mine: boolean }[]): Map<number, Hit> {
  const out = new Map<number, Hit>();
  /** Until which line each side still owes an answer. */
  const owes = { mine: -1, theirs: -1 };
  lines.forEach(({ text, mine }, k) => {
    // Hardly a message has to do with it, and a chat can have half a million.
    if (text.length > 400 || (owes[mine ? 'mine' : 'theirs'] < k && !MAYBE_AGE.test(text))) return;
    const t = foldForRules(text).trim();
    const self = mine ? 'mine' : 'theirs';
    const other = mine ? 'theirs' : 'mine';
    const asked = ASKS_AGE.test(t);
    if (owes[self] >= k) {
      const m = BARE_AGE.exec(t);
      if (m !== null) {
        owes[self] = -1;
        const n = NUMBER_WORDS[m[1] as string] ?? Number(m[1]);
        if (n >= 8 && n < 18) out.set(k, { reason: 'minor', words: text.trim().slice(0, 40), age: n });
        if (AND_YOU.test(t)) owes[other] = k + ANSWER_WITHIN;
      }
    }
    if (asked) owes[other] = k + ANSWER_WITHIN;
  });
  return out;
}

/** Every message of the two that says an age under 18, by its place in the list. The one thing
 *  that is looked for in the whole chat, so it is looked for once. */
const agesIn = (messages: readonly Message[], chat: Chat): ReadonlyMap<number, Hit[]> => remember(messages, `ages of ${chat.you} and ${chat.them}`, () => {
  const only = new Set(ALWAYS);
  const seen = new Map<string, Hit[]>(); // chats repeat themselves
  const out = new Map<number, Hit[]>();
  for (const { m, i } of chat.lines) {
    const said = saidIn(m);
    if (said === null) continue;
    let hits = seen.get(said);
    if (hits === undefined) seen.set(said, (hits = stopsOf(said, 'message', only)));
    if (hits.length > 0) out.set(i, hits);
  }
  const texts = chat.lines.filter(({ m }) => m.kind === 'text');
  for (const [k, hit] of agesAnswered(texts.map(({ m, mine }) => ({ text: m.text, mine })))) {
    const { i } = texts[k] as Chat['lines'][number];
    if (!out.has(i)) out.set(i, [hit]);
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
    const said = saidIn(m);
    if (said !== null) {
      const age = (now - m.ts) / DAY;
      const back = laterDays.size - (laterDays.has(dayOf(m)) ? 1 : 0) >= CAME_BACK_DAYS;
      // The reader's own no is theirs to change, and drink wears off.
      const serious = age <= RECENT_DAYS;
      const refusal = !mine && !(back && laterMessages >= CAME_BACK_MESSAGES);
      const space = !mine && age <= RECENT_DAYS && !back;
      const key = `${serious}${refusal}${space}`;
      let only = wanted.get(key);
      if (only === undefined) wanted.set(key, (only = new Set([...(serious ? SERIOUS : []), ...(refusal ? REFUSALS : []), ...(space ? (['needs-space'] as const) : [])])));
      for (const hit of [...(ages.get(line.i) ?? []), ...(only.size > 0 ? stopsOf(said, 'message', only) : [])]) {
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

/** Is the pasted message the last one they wrote in the chat? Then what the reader sent after it
 *  is still without an answer, however old message and tries are. Only for a message long enough
 *  not to be written twice by chance: a "hey" after a silence may be a new one. */
function isTheirLast(chat: Chat, incoming: string): boolean {
  const last = [...chat.lines].reverse().find((l) => !l.mine);
  if (last === undefined || last.m.kind !== 'text') return false;
  const fold = (s: string): string => foldForRules(s).replace(/[^\p{L}\p{N}]+/gu, '');
  const now = fold(incoming);
  return [...now].length >= (JAPANESE.test(now) ? 6 : 12) && now === fold(last.m.text);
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
  // An age may be an answer: to a line before, or to the message itself.
  const talk = [...before.map((b) => ({ text: b.text, mine: b.sender === 'you' })), ...(incoming === null ? [] : [{ text: incoming, mine: false }])];
  for (const [k, hit] of agesAnswered(talk)) {
    const line = before[k];
    if (line === undefined) add(hit, 'incoming');
    else add(hit, 'before', line);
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
    if (incoming === null || isTheirLast(chat, incoming)) {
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
