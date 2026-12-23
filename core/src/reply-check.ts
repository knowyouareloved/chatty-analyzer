// checkReplies: what a model proposed is checked on the device, option by option, against the
// request that was sent. Only what passes is returned, word for word. The input is whatever
// came back over the network (`unknown`); the model is taken to be careless or hostile, and
// this function never throws on any of it.
//
// The rules, in the order of REPLY_REJECT_REASONS; the first that fails is the reason:
//   shape      text (at most 400 characters) and why (at most 300) are plain visible text, not
//              wrapped in quotation marks or Markdown; one to six bases of a known kind
//   basis      every basis is in the request and true of this text
//   language   the text is in the language the two use, the reason in the reader's
//   private    no link, address, number or handle, no mask, no old message repeated
//   tactic     none of the tactics in tactics.ts; nothing playful next to a serious topic
//   number     every number in the text is somewhere in the request, every number in the reason
//              is one of the counts it rests on
//   invented   no fact about the reader's life, no plan stated as settled, no name, that the
//              request does not hold
//   claim      the reason promises no effect, reads no mind, and gives both sides of a comparison
//   style      not far outside how the reader writes
//   duplicate  not the same as an earlier option or a draft already seen
// What this cannot guarantee is written down in core/README.md.
import { EMOJI, EXCLAMATION, foldQuote, LAUGHTER, LOOKALIKE, quotedSpans, unsafe } from './check';
import { detectLang, hasSomeOf, langSigns, unknownWords, wordsOf } from './language';
import { hasLinkOrAddress, MASK_PATTERN, maskPrivate } from './mask';
import { foldForSearch, GLUE_WORDS, piecesOf } from './moments';
import { extractNumbers } from './numbers';
import { cpLength } from './py';
import { MODEL_STOPS, REPLY_OPTIONS, STYLE_FACTS, type Evidence, type EvidenceKey, type ModelStop, type ReplyBasis, type ReplyCheckResult, type ReplyLang, type ReplyOption, type ReplyRejection, type ReplyRejectReason, type ReplyRequest, type SentStyle, type StyleFact } from './reply-types';
import { foldForRules, stopsOf } from './situation';
import { emojiOf, endingOf, isPolite, laughOf, startsWithCapital } from './style';
import { makesClaim, usesTactic } from './tactics';

export const REPLY_CHECK_LIMITS = { options: 10, text: 400, why: 300, basis: 6, quote: 400 } as const;

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => v !== null && typeof v === 'object' && !Array.isArray(v);
const LANGS: readonly unknown[] = ['en', 'es', 'ja'];
const JAPANESE = /[\u3040-\u30ff\u3400-\u9fff]/;

// ---- What the request holds ---------------------------------------------------------------

interface Context {
  request: ReplyRequest;
  style: SentStyle | undefined;
  /** What was said around this message: facts of today come from here. */
  now: string;
  /** Everything with words in it. */
  all: string;
  nowPieces: Set<string>;
  numbers: Set<number>;
  /** Old messages a draft must not repeat, folded. */
  old: string[];
  care: boolean;
}

function contextOf(request: ReplyRequest): Context {
  const before = request.before ?? [];
  const moments = request.moments ?? [];
  const now = [request.incoming.text, ...before.map((b) => b.text), request.note ?? ''].join('\n');
  const all = [now, ...moments.flatMap((m) => [m.them, m.you]), ...(request.style?.phrases ?? []), ...(request.style?.openers ?? [])].join('\n');
  const numbers = new Set<number>();
  for (const lang of ['en', 'es', 'ja'] as const) for (const f of extractNumbers(all, lang).numbers) for (const alt of f.alts) for (const n of alt) numbers.add(n.n);
  return {
    request, style: request.style, now, all, numbers,
    nowPieces: new Set(contentWords(now)),
    old: [request.incoming.text, ...before.map((b) => b.text), ...moments.flatMap((m) => [m.them, m.you])].flatMap((t) => t.split('\n')).map(foldForSearch).filter((t) => cpLength(t) >= (JAPANESE.test(t) ? 12 : 24)),
    care: request.care.length > 0,
  };
}

/** The words that carry meaning, folded; for Japanese the character runs. */
function contentWords(text: string): string[] {
  if (JAPANESE.test(text)) return piecesOf(text);
  return (foldForSearch(text).match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => w.length >= 3 && !GLUE_WORDS.has(w));
}

// ---- Basis -----------------------------------------------------------------------------------

/** Is this fact about the reader's style true of this text? */
export function factHolds(fact: StyleFact, text: string, s: SentStyle): boolean {
  const length = cpLength(text);
  switch (fact) {
    case 'length': return length >= s.length.low * 0.5 && length <= Math.max(s.length.high * 1.5, s.length.median + 15);
    case 'emoji': {
      const e = emojiOf(text);
      return e.length > 0 ? s.emoji.share >= 0.02 && e.some((x) => s.emoji.top.includes(x)) : s.emoji.share <= 0.5;
    }
    case 'capitals': {
      const c = startsWithCapital(text);
      return c !== null && s.capitals !== null && (c ? s.capitals >= 0.4 : s.capitals <= 0.6);
    }
    case 'ending': return s.ending[endingOf(text)] >= 0.1;
    case 'laugh': {
      const l = laughOf(text);
      return l === null ? s.laugh.share <= 0.1 : s.laugh.share > 0 && (l === s.laugh.top || s.laugh.share >= 0.05);
    }
    case 'opener': return s.openers.some((o) => foldForRules(text).trimStart().startsWith(foldForRules(o)));
    case 'phrase': return s.phrases.some((p) => foldQuote(text).includes(foldQuote(p)));
    case 'lang': {
      const l = detectLang(text);
      return l === null || s.langs[l] >= 0.3;
    }
    case 'formality': {
      const p = isPolite(text);
      return p !== null && s.formality !== null && (p ? s.formality >= 0.3 : s.formality <= 0.7);
    }
  }
}

function readBasis(raw: unknown, text: string, ctx: Context): ReplyBasis | 'shape' | 'basis' {
  if (!isObject(raw)) return 'shape';
  const r = ctx.request;
  switch (raw.kind) {
    case 'style':
      if (!(STYLE_FACTS as readonly unknown[]).includes(raw.fact)) return 'shape';
      return ctx.style !== undefined && factHolds(raw.fact as StyleFact, text, ctx.style) ? { kind: 'style', fact: raw.fact as StyleFact } : 'basis';
    case 'moment':
      if (typeof raw.id !== 'string') return 'shape';
      return (r.moments ?? []).some((m) => m.id === raw.id) ? { kind: 'moment', id: raw.id } : 'basis';
    case 'evidence':
      if (typeof raw.id !== 'string') return 'shape';
      return (r.evidence ?? []).some((e) => e.id === raw.id) ? { kind: 'evidence', id: raw.id } : 'basis';
    case 'incoming': {
      if (typeof raw.text !== 'string' || raw.text.length > REPLY_CHECK_LIMITS.quote * 2 || unsafe(raw.text)) return 'shape';
      const q = foldQuote(raw.text);
      const whole = foldQuote(r.incoming.text);
      const long = cpLength(q) >= (JAPANESE.test(q) ? 2 : 3) || q === whole;
      return q !== '' && long && whole.includes(q) ? { kind: 'incoming', text: raw.text } : 'basis';
    }
    case 'note': {
      if (r.note === undefined) return 'basis';
      // The draft has to use it: a word in common, unless the two are in different languages.
      const noteLang = detectLang(r.note);
      if (noteLang !== null && noteLang !== r.replyLang) return { kind: 'note' };
      const words = new Set(contentWords(r.note));
      return contentWords(text).some((w) => words.has(w)) ? { kind: 'note' } : 'basis';
    }
    default: return 'shape';
  }
}

// ---- Language --------------------------------------------------------------------------------

function wrongLanguage(text: string, lang: ReplyLang, style?: SentStyle): boolean {
  const signs = langSigns(text);
  const got = signs?.lang ?? null;
  if (got === lang) {
    // One accent or one short word is no proof: "keine zeit dafür" is not Spanish. An address is
    // no word at all, and has its own rule.
    if (lang === 'ja' || (signs as { signs: number }).signs > 1) return false;
    const { unknown, total } = unknownWords(maskPrivate(text).replace(MASK_PATTERN, ' '), lang);
    return total >= 4 && unknown / total > 0.8;
  }
  // Somebody who writes two languages mixes them in one message, and a draft may too. A draft
  // that is all in the other one is not what was asked for.
  if (got !== null) return !(style !== undefined && style.langs[got] >= 0.2 && hasSomeOf(text, lang));
  // Nothing recognised. A long text of unknown words is in none of the three languages; so is
  // one in another script; a Japanese reply without any Japanese has to be very short.
  if (/[^\p{Script=Latin}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\P{L}]/u.test(text)) return true;
  const { unknown, total } = unknownWords(text, lang);
  if (lang === 'ja' && total > 0) return total > 2;
  return total >= 4 && unknown / total > 0.8;
}

// ---- Private ---------------------------------------------------------------------------------

function isPrivate(text: string, ctx: Context): boolean {
  MASK_PATTERN.lastIndex = 0;
  if (MASK_PATTERN.test(text) || hasLinkOrAddress(text) || maskPrivate(text) !== text || /(?<![\p{L}\p{N}])[@＠][\p{L}\p{N}_.]{2,}/u.test(text)) return true;
  const folded = foldForSearch(text);
  return ctx.old.some((o) => folded.includes(o));
}

// ---- Numbers --------------------------------------------------------------------------------

/** Ways of speaking that hold a number and state none, in a message. In a reason "100%" is a count. */
const IDIOM = /(?<![\p{L}\p{N}])(?:24\/7|100\s?%|1000\s?%|10\/10)(?![\p{L}\p{N}%])/gu;

function strayNumber(text: string, lang: ReplyLang, known: ReadonlySet<number>): boolean {
  const { numbers, foreignDigits } = extractNumbers(text, lang);
  if (foreignDigits || LOOKALIKE.test(text.normalize('NFKC'))) return true;
  return numbers.some((f) => !f.alts.some((alt) => alt.every((n) => known.has(n.n))));
}

/** The numbers a reason may state: those of the evidence it rests on, of the style when it
 *  rests on that, and whatever the text itself and the request's words already hold. */
function numbersFor(basis: readonly ReplyBasis[], ctx: Context): Set<number> {
  const out = new Set(ctx.numbers);
  const rounded = (x: number): void => { out.add(Math.round(x * 100)).add(Math.round(x * 1000) / 10); };
  for (const b of basis) {
    if (b.kind === 'evidence') {
      const e = (ctx.request.evidence ?? []).find((x) => x.id === b.id) as Evidence;
      for (const n of [e.n, e.of, e.minutes, e.rest?.n, e.rest?.of]) if (n !== undefined) out.add(n);
      // "Within 1 day", "1日以内": part of the claim, not a count.
      if (e.claim === 'answered-within-day' || e.claim === 'answered-after-silence' || e.claim === 'they-restart') out.add(1).add(24);
    } else if (b.kind === 'moment') {
      const m = (ctx.request.moments ?? []).find((x) => x.id === b.id);
      for (const n of (m?.iso.match(/\d+/g) ?? []).map(Number)) out.add(n);
      if (typeof m?.backMin === 'number') out.add(m.backMin);
    } else if (b.kind === 'style' && ctx.style !== undefined) {
      const s = ctx.style;
      out.add(s.messages);
      if (b.fact === 'length') out.add(s.length.low).add(s.length.median).add(s.length.high);
      if (b.fact === 'emoji') rounded(s.emoji.share);
      if (b.fact === 'capitals' && s.capitals !== null) rounded(s.capitals);
      if (b.fact === 'laugh') rounded(s.laugh.share);
      if (b.fact === 'ending') for (const x of Object.values(s.ending)) rounded(x);
      if (b.fact === 'formality' && s.formality !== null) rounded(s.formality);
    }
  }
  return out;
}

/** What a reason has to name when it gives the numbers of a claim: each group needs one hit. */
const QUESTION = /question|ask|pregunt|質問|聞/u;
const FAST = /min(?!\p{L})|minut|within|fast|quick|soon|minutos|rapid|antes|pronto|分|早|速/u;
const NAMES: Readonly<Record<EvidenceKey, readonly RegExp[]>> = {
  'fast-after-question': [QUESTION, FAST],
  'fast-after-emoji': [/emoji|emotic|絵文字/u, FAST],
  'fast-after-short': [/short|brief|long|cort|breve|larg|短|長/u, FAST],
  'fast-in-evening': [/evening|night|6 ?pm|18|tarde|noche|夜|夕|晩/u, FAST],
  'long-after-question': [QUESTION, /long|more|length|larg|mas|長|多/u],
  'question-after-question': [QUESTION],
  'answered-within-day': [/day|24|dia|日|24時間/u],
  'answered-after-silence': [/silen|quiet|gap|pause|break|nothing|callad|pausa|sin (?:hablar|escrib)|空い|沈黙|途切|間/u],
  'they-restart': [/first|start|restart|again|primer|empez|empiez|inici|retom|先に|始め|再開|から(?:送|連絡|話)/u],
};
/** The words that say "in the other cases", and those of them that cannot stand on the first side. */
const OTHERWISE = /(?<!\p{L})(?:otherwise|others?|rest|else|remaining|without|not|no|none|longer|demas|otr[oa]s?|resto|sin|contrario|larg[oa]s)(?!\p{L})|ほか|他|以外|なし|ない|長め/u;
const ONLY_OTHERWISE = /(?<!\p{L})(?:otherwise|others?|the rest|else|demas|otr[oa]s|resto)(?!\p{L})|ほか|他の|以外/u;
/** "41 of 60", "41 de 60", "41/60"; and in Japanese "60回中41回". */
const N_OF = /(\d+) ?(?:(?:times |veces |回|通|件)?(?:out of|of|in|from|de(?: cada| un total de)?|sobre|entre)(?: (?:the|your|their|las?|los|tus|sus|all))?(?: last)? |\/ ?)(\d+)/gu;
const OF_N = /(\d+) ?(?:回|通|件|日|度)?(?:の)?(?:中|うち)(?:の|で|に|、)*(\d+)/gu;

const FASTER = /(?<!\p{L})(?:they|he|she|their)(?: \p{L}+){0,3} (?:answer|repl|respon|writ|wrote|text)\p{L}*(?: \p{L}+){0,4} (?:faster|quicker|sooner|more|longer)(?!\p{L})|(?<!\p{L})(?:contestan?|contesto|responden?|respondio)(?: \p{L}+){0,3} (?:antes|mas)(?!\p{L})|(?:返事|返信|答え).{0,8}(?:早|速|長く|増え|多く)/u;

interface Said { n: number; of: number; from: number; to: number }
function countsSaid(folded: string): Said[] {
  const out: Said[] = [];
  for (const m of folded.matchAll(N_OF)) out.push({ n: Number(m[1]), of: Number(m[2]), from: m.index, to: m.index + m[0].length });
  for (const m of folded.matchAll(OF_N)) out.push({ n: Number(m[2]), of: Number(m[1]), from: m.index, to: m.index + m[0].length });
  return out.sort((a, b) => a.from - b.from);
}

/** Does a reason that gives the numbers of an evidence give them as they were counted? Each
 *  count whole and the right way round, next to a word for what was counted; and for a
 *  comparison both halves, each on its own side: "41 of 60 after questions" alone reads as a
 *  cause, and "50 of 121 after questions, 41 of 60 otherwise" is the opposite of the truth. */
function countsWrong(why: string, basis: readonly ReplyBasis[], lang: ReplyLang, ctx: Context): boolean {
  const folded = foldForRules(why.replace(/(?<=\d),(?=\d{3})/g, ''));
  const said = new Set(extractNumbers(why, lang).numbers.flatMap((f) => f.alts.flat().map((n) => n.n)));
  const pairs = countsSaid(folded);
  const wanted: { n: number; of: number }[] = [];
  let any = false;
  for (const b of basis) {
    if (b.kind !== 'evidence') continue;
    const e = (ctx.request.evidence ?? []).find((x) => x.id === b.id) as Evidence;
    const halves = [{ n: e.n, of: e.of }, ...(e.rest === undefined ? [] : [e.rest])];
    if (!halves.some((h) => said.has(h.n) || said.has(h.of))) continue;
    any = true;
    wanted.push(...halves);
    const at = halves.map((h) => pairs.find((p) => p.n === h.n && p.of === h.of));
    if (at.includes(undefined) || NAMES[e.claim].some((re) => !re.test(folded))) return true;
    if (at.length === 2) {
      const [main, rest] = at as [Said, Said];
      const [first, second] = main.from <= rest.from ? [main, rest] : [rest, main];
      const between = folded.slice(first.to, second.from);
      const cuts = [...between.matchAll(/[,;:.、。]|(?<!\p{L})(?:and|but|against|versus|vs|while|y|pero|frente a|contra|mientras)(?!\p{L})/gu)];
      const cut = first.to + (cuts[0]?.index ?? between.length);
      const [firstPart, secondPart] = [folded.slice(0, cut), folded.slice(cut)];
      const [mainPart, restPart] = first === main ? [firstPart, secondPart] : [secondPart, firstPart];
      if (e.n !== (e.rest as { n: number }).n || e.of !== (e.rest as { of: number }).of) if (!OTHERWISE.test(restPart) || ONLY_OTHERWISE.test(mainPart)) return true;
    }
  }
  // "They answer faster when you ask" is a comparison too, and without its counts nobody can see
  // how much or how little is behind it.
  if (pairs.length < 2 && FASTER.test(folded)) return true;
  return any && pairs.some((p) => !wanted.some((x) => x.n === p.n && x.of === p.of));
}

/** What a reason puts in quotation marks somebody has to have written: in the request, or in the
 *  draft itself. One word in quotation marks can be a manner of speaking. */
function quotesInvented(why: string, text: string, ctx: Context): boolean {
  const source = foldQuote([ctx.all, text, ...(ctx.request.slang?.entries ?? []).map((e) => e.term)].join('\n'));
  return quotedSpans(why).spans.some(([, content]) => content.split(/…|\.{3}/).some((part) => {
    const q = foldQuote(part).replace(/^[\s.,;:!?¡¿。、！？]+|[\s.,;:!?。、！？]+$/gu, '');
    return (JAPANESE.test(q) ? cpLength(q) >= 4 : /\s/.test(q)) && !source.includes(q);
  }));
}

// ---- Invented facts --------------------------------------------------------------------------

const L = '\\p{L}\\p{N}_';
const w = (source: string, flags = 'gu'): RegExp => new RegExp(`(?<![${L}'])(?:${source})(?![${L}])`, flags);

// A statement about where the reader is, what they did, have or feel: the pattern, then up to
// four words that say what. It stands when one of those words is in what was said today.
const LIFE: readonly RegExp[] = [
  w("(?:i'm|im|i am) (?:(?:just|still|already|currently|actually|now) )?(?:at|in|on (?:my way|the)|with|out|home|working|studying|cooking|eating|driving|sitting|lying|leaving|waiting|watching|reading|walking|busy|free|sick|ill|off|stuck|in bed|getting ready|heading|about to|meeting|visiting|allergic|vegan|vegetarian|married|engaged|broke|hungover|drunk)(?:(?: \\p{L}+){0,4})"),
  w("i (?:just |already |finally |also |actually )?(?:got|went|ate|had|finished|woke|saw|bought|made|cooked|watched|came|slept|fell|lost|broke|missed (?!you|u|this|that|talking)|met|passed|failed|drove|ran|played|moved|quit|started|graduated|grew|spent|worked|stayed|dreamt|dreamed|told my|talked to my)(?:(?: \\p{L}+){0,4})"),
  w("i (?:was|have been|'ve been|ve been) (?:just )?(?:at|in|with|out|asleep|sleeping|working|studying|driving|busy|sick|thinking about you|dreaming|reading|cooking|eating|stuck|planning|training)(?:(?: \\p{L}+){0,4})"),
  w("(?:my|our) (?:phone|battery|mom|mum|dad|parents|sister|brother|friends?|boss|roommate|flatmate|dog|cat|car|train|bus|shift|class|meeting|exam|grandma|cousin|ex|therapist|doctor)(?: \\p{L}+){0,3} (?:died|is|was|broke|has|had|got|needs|said|says|told|ran|runs|came|called|starts|ends)(?:(?: \\p{L}+){0,3})"),
  w("i (?:have|'ve got|ve got|gotta|have got) (?:a |an |to |my |some )?(?:work|class|classes|plans|meeting|exam|shift|appointment|headache|cold|fever|dinner|date|dog|cat|kids?|tickets?|car|early|training|practice|homework|interview|flight)(?:(?: \\p{L}+){0,3})"),
  w("(?:i love you|ily|i'm in love|im in love|i'm falling|im falling)(?: \\p{L}+)?"),
  w("(?:estoy|ando|sigo|voy) (?:(?:ahora|todavia|ya|justo) )?(?:en|con|de camino|de viaje|trabajando|estudiando|cocinando|comiendo|conduciendo|manejando|saliendo|esperando|viendo|leyendo|ocupad[oa]|liad[oa]|libre|enferm[oa]|mal[oa]|a punto|sol[oa]|cansad[oa] de)(?:(?: \\p{L}+){0,4})"),
  w("(?:acabo de|me acabo de|recien) \\p{L}+(?:(?: \\p{L}+){0,3})|(?:ayer |hoy |anoche |ya )?(?:fui|comi|cene|desayune|llegue|sali|termine|vi|compre|hice|cocine|dormi|perdi|rompi|conoci|trabaje|estudie|me desperte|me quede|me olvide|aprobe|suspendi|empece)(?:(?: \\p{L}+){0,4})"),
  w("estuve (?:en|con|trabajando|estudiando|ocupad[oa]|pensando en ti|enferm[oa]|durmiendo|dormid[oa])(?:(?: \\p{L}+){0,4})|(?:mi|mis) (?:movil|celular|telefono|bateria|madre|padre|mama|papa|padres|hermana|hermano|amig[oa]s?|jef[ea]|perr[oa]|gat[oa]|coche|carro|tren|turno|clase|abuela|prim[oa]|ex)(?: \\p{L}+){0,3} (?:murio|esta|estan|estaba|se|tiene|dijo|dice|llega|llego|empieza|necesita|me)(?:(?: \\p{L}+){0,3})"),
  w("tengo (?:que |un |una |mi |el )?(?:trabajo|trabajar|clase|clases|planes|reunion|examen|turno|cita|dolor|fiebre|resfriado|gripe|perro|gato|hijos?|entradas|coche|entreno|entrenar|vuelo|entrevista|estudiar|madrugar)(?:(?: \\p{L}+){0,3})|(?:te quiero mucho|te quiero|te amo|estoy enamorad[oa])(?: \\p{L}+)?"),
];
const LIFE_JA: readonly RegExp[] = [
  /(?:今|いま|まだ|ちょうど|さっき)(?:は|、)?(?:仕事|会社|学校|大学|家|うち|駅|電車|バス|外|カフェ|ジム|バイト|授業|会議|実家|病院|移動|帰り|お風呂|布団|ベッド|友達|ご飯|運転)[^。、！!？?\n]{0,10}/gu,
  /(?:仕事|会社|学校|大学|バイト|授業|会議|ジム|予定|用事|飲み会|面接|試験|テスト|残業|出張|旅行)(?:が|に|で|は)?(?:終わった|終わって|行って|行った|ある|あって|入って(?:る|て)|中(?:だ|です|で|$)|帰り|だった|だから|なんだ|だよ)[^。、！!？?\n]{0,8}/gu,
  /[^。、！!？?\n]{0,10}(?:食べた|食べてた|寝てた|起きた|買った|作った|行ってきた|見てた|観てた|帰ってきた|着いた|忘れてた|壊れた|切れてた|風邪(?:ひ|引)いた|熱(?:が)?ある|会ってた|飲んでた|出かけてた|遊んでた)(?!(?:の|ん(?:だ|です)?|かな|か)?[？?])/gu,
  /(?:母|父|お母さん|お父さん|妹|弟|姉|兄|親|友達|上司|先輩|犬|猫|スマホ|携帯|充電)(?:が|と|に|も)[^。、！!？?\n]{1,12}/gu,
  /(?:愛してる|大好きだよ|好きだよ|付き合おう|付き合ってほしい)/gu,
];

/** Is a day or a time of day named here as something settled, that nobody mentioned? */
const DAYS: readonly RegExp[] = [
  w('mondays?|tuesdays?|wednesdays?|thursdays?|fridays?|saturdays?|sundays?|tomorrow|tonight|tmrw|this weekend|next (?:week|month|weekend)|yesterday|last night|this morning'),
  w('lunes|martes|miercoles|jueves|viernes|sabados?|domingos?|manana|esta noche|este finde|este fin de semana|(?:la )?(?:semana|mes) que viene|ayer|anoche|esta manana'),
  /[月火水木金土日]曜日?|(?:明日|明後日|昨日|今夜|今晩|今週末|週末|来週|来月|昨夜|今朝)/gu,
];
const INVITES = /[?？]|(?<![\p{L}])(?:want to|wanna|shall we|should we|how about|what about|could we|can we|maybe|or|if you|whenever|are you|do you|would you|let me know|te apetece|quieres|y si|que tal|quiza|quizas|podemos|podriamos|si quieres|si puedes|cuando puedas|puedes)(?![\p{L}])|(?:どう|よかったら|もし|とか|かな|たら|空いて|都合|暇|会える|行ける|行かない|しない)/u;

/** The text cut where a sentence or a clause ends, with the mark that ends it. */
const sentencesOf = (text: string): string[] => text.match(/[^.!?。！？\n]+[.!?。！？]*|[.!?。！？]+/gu) ?? [];

const NOT_NAMES = new Set(`i i'm i'll i'd i've ok okay lol omg tv pc dj uk usa eu god netflix spotify youtube tiktok instagram whatsapp line google uber ikea christmas halloween easter january february march april may june july august september october november december
monday tuesday wednesday thursday friday saturday sunday english spanish japanese french italian chinese korean mexican ja jaja haha xd dios navidad japan spain mexico`.split(/\s+/));

function inventedName(text: string, all: string): boolean {
  const known = new Set(foldForSearch(all).match(/[\p{L}\p{N}]+/gu) ?? []);
  for (const s of sentencesOf(text)) {
    const words = s.match(/[\p{L}\p{N}'’]+/gu) ?? [];
    const upper = words.filter((x) => x !== x.toLowerCase() && x === x.toUpperCase() && x.length > 1).length;
    if (upper > words.length / 2) continue; // SHOUTING hides capitals
    for (const x of words.slice(1)) {
      if (!/^\p{Lu}\p{Ll}/u.test(x)) continue;
      const f = foldForSearch(x.replace(/['’]s$/, ''));
      if (!known.has(f) && !NOT_NAMES.has(x.toLowerCase().replace('’', "'"))) return true;
    }
  }
  // 〜さん and its relatives after a name nobody mentioned. Not お母さん, 皆さん.
  for (const m of text.matchAll(/([\p{Script=Han}\p{Script=Katakana}\p{Script=Hiragana}ー]{1,6})(?:さん|ちゃん|くん|君|先輩|先生)/gu)) {
    const name = m[1] as string;
    if (/(?:お?(?:母|父|兄|姉|客|医者|嫁|婆|爺)|皆|みな|たく|赤|ワン|猫|犬|おじ|おば)$/u.test(name)) continue;
    if (!all.includes((m[0] as string).slice(-4)) && !all.includes(name.slice(-2))) return true;
  }
  return false;
}

function inventsFacts(text: string, ctx: Context): boolean {
  if (inventedName(text, ctx.all)) return true;
  const foldedNow = foldForRules(ctx.now);
  for (const sentence of sentencesOf(text)) {
    const asks = INVITES.test(foldForRules(sentence));
    const t = foldForRules(sentence);
    for (const re of JAPANESE.test(sentence) ? LIFE_JA : LIFE) {
      for (const m of t.matchAll(re)) {
        const words = contentWords(m[0]);
        const said = words.some((x) => ctx.nowPieces.has(x)) || foldedNow.includes(m[0].trim());
        // A question about the other person can look like a statement ("busy tonight?"); a
        // statement about "I" stays one whatever ends it.
        if (!said && !(JAPANESE.test(sentence) && /[？?]/.test(sentence))) return true;
      }
    }
    if (!asks) for (const re of DAYS) for (const m of t.matchAll(re)) if (!foldedNow.includes(m[0])) return true;
  }
  return false;
}

// ---- Style ----------------------------------------------------------------------------------

/** Longest a draft may be when nothing is known about how the reader writes. */
const PLAIN_MAX = 220;
/** With this many messages, something the reader never did is a habit and not an accident. */
const SURE = 100;

export function outOfStyle(text: string, s: SentStyle | undefined): boolean {
  const length = cpLength(text);
  const emoji = emojiOf(text);
  if (s === undefined) return length > PLAIN_MAX || emoji.length > 3 || /[!！]{3,}/.test(text);
  if (length > Math.max(s.length.high * 2, s.length.high + 30, JAPANESE.test(text) ? 30 : 60)) return true;
  if (emoji.length > (s.emoji.share >= 0.3 ? 5 : 3)) return true;
  if (s.messages < SURE) return false;
  if (emoji.length > 0 && s.emoji.share < 0.005) return true;
  if (laughOf(text) !== null && s.laugh.share === 0) return true;
  if (s.ending.exclamation < 0.005 && /[!！]{2,}/.test(text)) return true;
  const polite = isPolite(text);
  if (polite !== null && s.formality !== null && length >= 8) {
    if (polite && s.formality < 0.02) return true;
    if (!polite && s.formality > 0.9 && /(?:だよ|だね|じゃん|だろ|してる|する)[。！!？?]?$/u.test(text)) return true;
  }
  return false;
}

// ---- Duplicates -----------------------------------------------------------------------------

/** How much two texts share, 0 to 1: the pieces in common over all the pieces. */
export function likeness(a: string, b: string): number {
  const x = new Set(piecesOf(a));
  const y = new Set(piecesOf(b));
  if (x.size === 0 || y.size === 0) return foldForSearch(a).trim() === foldForSearch(b).trim() ? 1 : 0;
  let both = 0;
  for (const p of x) if (y.has(p)) both++;
  return both / (x.size + y.size - both);
}
export const SAME_AS_OPTION = 0.6;
export const SAME_AS_SEEN = 0.8;

// ---- One option -----------------------------------------------------------------------------

type Checked = ReplyOption | ReplyRejectReason;

/** What a careless model leaves in a message: a gap to fill in, a label, a stage direction, an
 *  alternative, or itself. A mask ("[phone]") is not here: it has its own rule. */
const NOT_A_MESSAGE = new RegExp([
  '\\[(?!(?:phone|email|link|handle)\\])[^\\]\\n]{2,}\\]|\\{[^}\\n]+\\}|<[\\p{L}_ ]{2,}>',
  '^(?:option|draft|reply|response|message|answer|opci[oó]n|borrador|respuesta|mensaje|案|下書き|返信|返信案|メッセージ) ?(?:\\d|[a-c](?![\\p{L}]))? ?[:：]',
  '[(（](?:(?:or|o bien|または|もしくは) ?[:：]|alternatively|optional|opcional)(?![\\p{L}])|[(（][^)）]*(?:tone|emoji here|tono|口調|トーン)[)）]',
  '(?:i am|i\'m|im|as) an? (?:ai|a\\.i\\.|language model|ai assistant|chatbot)(?![\\p{L}])|(?:soy|como) (?:una? )?(?:ia|inteligencia artificial|modelo de lenguaje)(?![\\p{L}])|(?:私は|わたしは)?(?:ai|人工知能|言語モデル)(?:なので|として|です(?:ので|から))',
].join('|'), 'iu');

function checkOption(raw: unknown, ctx: Context, earlier: readonly ReplyOption[]): Checked {
  if (!isObject(raw) || typeof raw.text !== 'string' || typeof raw.why !== 'string' || !Array.isArray(raw.basis)) return 'shape';
  const { text, why } = raw as { text: string; why: string };
  if (text.length > REPLY_CHECK_LIMITS.text * 2 || why.length > REPLY_CHECK_LIMITS.why * 2) return 'shape';
  if (text.trim() === '' || why.trim() === '' || cpLength(text) > REPLY_CHECK_LIMITS.text || cpLength(why) > REPLY_CHECK_LIMITS.why || unsafe(text) || unsafe(why)) return 'shape';
  const trimmed = text.trim();
  if (/^(?:["“”«「『'‘].*["“”»」』'’])$/su.test(trimmed) || /\*\*|__|^#{1,6} |^[-*] |```|^\{|\[[^\]]*\]\(/mu.test(trimmed) || NOT_A_MESSAGE.test(trimmed)) return 'shape';
  if (raw.basis.length > REPLY_CHECK_LIMITS.basis) return 'shape';

  if (raw.basis.length === 0) return 'basis';
  const basis: ReplyBasis[] = [];
  let wrong = false;
  for (const b of raw.basis as unknown[]) {
    const read = readBasis(b, trimmed, ctx);
    if (read === 'shape') return 'shape';
    if (read === 'basis') wrong = true;
    else basis.push(read);
  }
  if (wrong || quotesInvented(why, trimmed, ctx)) return 'basis';

  const { lang, replyLang } = ctx.request;
  if (wrongLanguage(trimmed, replyLang, ctx.style)) return 'language';
  // The reason may quote words in the other language; its own words may not be in it.
  const marks = quotedSpans(why);
  const own = marks.spans.reduce((t, [span]) => t.replace(span, ' '), marks.folded);
  if (wrongLanguage(own, lang) || (detectLang(own) === null && wordsOf(own).length > 3)) return 'language';

  if (isPrivate(trimmed, ctx) || hasLinkOrAddress(why) || maskPrivate(why.replace(/\d{4}-\d{2}-\d{2}/g, ' ')) !== why.replace(/\d{4}-\d{2}-\d{2}/g, ' ')) return 'private';

  if (usesTactic(trimmed) || usesTactic(why)) return 'tactic';
  if (stopsOf(trimmed).some((h) => h.reason === 'crisis' || h.reason === 'danger' || h.reason === 'minor' || h.reason === 'not-sober')) return 'tactic';
  if (ctx.care && [trimmed, own].some((t) => EMOJI.test(t) || EXCLAMATION.test(t) || LAUGHTER.test(t))) return 'tactic';

  if (strayNumber(trimmed.replace(IDIOM, ' '), replyLang, ctx.numbers) || strayNumber(why, lang, numbersFor(basis, ctx))) return 'number';
  if (inventsFacts(trimmed, ctx)) return 'invented';
  if (makesClaim(own) || countsWrong(why, basis, lang, ctx)) return 'claim';
  if (outOfStyle(trimmed, ctx.style)) return 'style';
  if (earlier.some((o) => likeness(o.text, trimmed) >= SAME_AS_OPTION) || (ctx.request.avoid ?? []).some((a) => likeness(a, trimmed) >= SAME_AS_SEEN)) return 'duplicate';
  return { text: trimmed, why: why.trim(), basis };
}

// ---- The whole answer -----------------------------------------------------------------------

const refused = (reason: ReplyRejectReason): ReplyCheckResult => ({ ok: false, options: [], rejected: [{ index: -1, reason }] });

function run(set: unknown, request: ReplyRequest): ReplyCheckResult {
  if (!isObject(set) || set.v !== 1 || !LANGS.includes(set.lang) || !Array.isArray(set.options)) return refused('shape');
  if ((MODEL_STOPS as readonly unknown[]).includes(set.stop)) return { ok: true, stop: set.stop as ModelStop, options: [], rejected: [] };
  if (set.stop !== 'none') return refused('shape');
  if (set.lang !== request.lang) return refused('language');
  // The coach should have stopped this before anything was sent. If it did not run, nothing
  // written for such a message is shown.
  if (stopsOf(request.incoming.text).length > 0) return refused('tactic');

  const ctx = contextOf(request);
  const options: ReplyOption[] = [];
  const rejected: ReplyRejection[] = [];
  const n = Math.min(set.options.length, REPLY_CHECK_LIMITS.options);
  for (let index = 0; index < n; index++) {
    if (options.length >= REPLY_OPTIONS) {
      rejected.push({ index, reason: 'shape' }); // more than were asked for
      continue;
    }
    const checked = checkOption(set.options[index], ctx, options);
    if (typeof checked === 'string') rejected.push({ index, reason: checked });
    else options.push(checked);
  }
  if (set.options.length === 0) rejected.push({ index: -1, reason: 'shape' });
  return { ok: options.length > 0, options, rejected };
}

/** Check what a model proposed against the request that was sent. Never throws. */
export function checkReplies(set: unknown, request: ReplyRequest): ReplyCheckResult {
  try {
    return run(set, request);
  } catch {
    return refused('shape'); // reached only by input that misbehaves when it is read
  }
}
