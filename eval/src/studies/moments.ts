// Study 3: does findSimilarMoments bring back the moment that matters?
//
// Into a chat of some thousand everyday exchanges, one exchange is planted that is about the
// same thing as a later message, in other words. How often is it among the three that come
// back? Methods: the three latest exchanges (the baseline: no search at all), words in common
// (Jaccard), BM25 on whole words, BM25 on words and character runs (what the product uses).
// And the opposite: when nothing alike was ever said, how often does something come back
// anyway?
//
// The pairs were written by hand. CHOOSING was used to compare the methods and to set the rule;
// CHECKING was written afterwards and the tables of the README are about it. `near` pairs share a rare
// word; `far` pairs mean the same and share next to none, which no method without knowledge of
// meaning can be expected to find.
import { findSimilarMoments, type Message } from '@rumu/core';
import { foldForSearch, piecesOf } from '../../../core/src/moments';
import type { Lang } from '../lines';
import { rng } from '../rng';
import { makeWriter } from './writers';

export interface Pair { lang: Lang; kind: 'near' | 'far'; past: string; now: string }
const pairs = (lang: Lang, kind: Pair['kind'], list: readonly (readonly [string, string])[]): Pair[] => list.map(([past, now]) => ({ lang, kind, past, now }));

export const CHOOSING: readonly Pair[] = [
  ...pairs('en', 'near', [
    ['how did the interview go??', 'so how was your interview today'], ['my boss yelled at me in front of everyone', 'ugh my boss again, he yelled at the whole team'], ['do you want to meet my parents', 'my parents want to meet you'], ['i failed the driving test', 'driving test tomorrow, im so scared'],
    ['are you mad at me', 'you seem mad, did i do something'], ['happy birthday!! 🎂', 'its my birthday soon'], ['i got the job!!!', 'they gave me the job omg'], ['can we talk about last night', 'i keep thinking about last night'], ['my grandma is in hospital', 'grandma is back in the hospital'],
    ['which dress should i wear to the wedding', 'help me pick a dress for saturday'], ['i broke up with my flatmate situation lol, moving out', 'im moving out next month finally'], ['the dog ate my shoes', 'guess what the dog ate this time'], ['wanna go to the beach this weekend', 'beach day?'], ['i cant sleep', 'cant sleep again, you awake?'],
  ]),
  ...pairs('en', 'far', [
    ['i feel like you never listen', 'sometimes its like talking to a wall with you'], ['i got promoted!', 'they made me team lead today'], ['im nervous about the flight', 'planes freak me out'], ['do you still have feelings for her', 'are you over your ex'], ['i passed!!', 'all my exams are done and i did well'], ['im starving', 'whats for dinner im so hungry'],
  ]),
  ...pairs('es', 'near', [
    ['¿cómo te fue en la entrevista?', 'qué tal la entrevista de hoy'], ['mi jefe me gritó delante de todos', 'mi jefe otra vez gritando'], ['¿quieres conocer a mis padres?', 'mis padres quieren conocerte'], ['suspendí el examen de conducir', 'mañana tengo el examen de conducir, qué miedo'],
    ['¿estás enfadado conmigo?', 'te noto enfadado, ¿hice algo?'], ['¡feliz cumpleaños!', 'pronto es mi cumpleaños'], ['¡me dieron el trabajo!', 'me han dado el trabajo, no me lo creo'], ['¿podemos hablar de lo de anoche?', 'no dejo de pensar en lo de anoche'], ['mi abuela está en el hospital', 'la abuela ha vuelto al hospital'],
    ['¿qué vestido me pongo para la boda?', 'ayúdame a elegir vestido para el sábado'], ['me mudo del piso por fin', 'me mudo el mes que viene'], ['el perro se comió mis zapatos', 'adivina qué se comió el perro'], ['¿vamos a la playa este finde?', '¿día de playa?'], ['no puedo dormir', 'otra vez sin poder dormir, ¿estás despierto?'],
  ]),
  ...pairs('es', 'far', [
    ['siento que nunca me escuchas', 'a veces es como hablarle a una pared'], ['¡me ascendieron!', 'hoy me hicieron jefa de equipo'], ['me da miedo el vuelo', 'los aviones me ponen fatal'], ['¿todavía sientes algo por ella?', '¿ya superaste a tu ex?'], ['¡aprobé!', 'terminé los exámenes y me fue genial'], ['me muero de hambre', '¿qué cenamos? tengo un hambre'],
  ]),
  ...pairs('ja', 'near', [
    ['面接どうだった？', '今日の面接うまくいった？'], ['上司にみんなの前で怒鳴られた', 'また上司が怒鳴ってる'], ['うちの親に会ってみない？', '親が会ってみたいって言ってる'], ['運転免許の試験落ちた', '明日免許の試験こわい'], ['怒ってる？', 'なんか怒ってるよね、私なにかした？'], ['誕生日おめでとう！', 'もうすぐ誕生日なんだ'],
    ['内定もらった！', 'ついに内定出た'], ['昨日の夜のこと話せる？', '昨日の夜のことずっと考えてる'], ['おばあちゃんが入院した', 'おばあちゃんまた入院'], ['結婚式にどのドレス着よう', '土曜のドレス一緒に選んで'], ['やっと引っ越しする', '来月引っ越しなんだ'], ['犬に靴かじられた', '犬がまた何かかじった'], ['週末海行かない？', '海行きたい'], ['眠れない', 'また眠れない、起きてる？'],
  ]),
  ...pairs('ja', 'far', [
    ['私の話ぜんぜん聞いてないよね', '壁に向かって話してるみたい'], ['昇進した！', '今日からチームリーダーだって'], ['飛行機こわい', '空の移動ほんと苦手'], ['まだあの子のこと好き？', '元カノのこと吹っ切れた？'], ['受かった！', '試験ぜんぶ終わって結果よかった'], ['お腹すいた', '晩ご飯なに？ぺこぺこ'],
  ]),
];

export const CHECKING: readonly Pair[] = [
  ...pairs('en', 'near', [
    ['my sister is getting married in june', 'so what are you wearing to my sisters wedding'], ['i lost my keys again', 'have you seen my keys'], ['do you like sushi', 'sushi tonight?'], ['the landlord is raising the rent', 'rent went up again, im so angry'], ['i want to learn to surf', 'signed up for surf lessons!!'],
    ['i think im allergic to your cat', 'your cat hates me i swear'], ['the concert tickets are sold out', 'got two concert tickets, come with me'], ['my back hurts so much', 'back pain is killing my mood'], ['what was the name of that wine', 'bring that wine from last time'], ['therapy was hard today', 'just got out of therapy'],
  ]),
  ...pairs('en', 'far', [['i hate mondays', 'back to the office tomorrow, kill joy'], ['you never reply', 'left on read again huh'], ['im homesick', 'i miss my mums house'], ['we should save money', 'im broke this month']]),
  ...pairs('es', 'near', [
    ['mi hermana se casa en junio', '¿qué te pones para la boda de mi hermana?'], ['perdí las llaves otra vez', '¿has visto mis llaves?'], ['¿te gusta el sushi?', '¿sushi esta noche?'], ['el casero sube el alquiler', 'otra vez subió el alquiler, qué rabia'], ['quiero aprender a surfear', 'me apunté a clases para surfear'],
    ['creo que soy alérgico a tu gato', 'tu gato me odia'], ['se agotaron las entradas del concierto', 'tengo dos entradas para el concierto, ven'], ['me duele mucho la espalda', 'la espalda me tiene de mal humor'], ['¿cómo se llamaba ese vino?', 'trae el vino de la otra vez'], ['hoy la terapia fue dura', 'acabo de salir de terapia'],
  ]),
  ...pairs('es', 'far', [['odio los lunes', 'mañana vuelta a la oficina'], ['nunca contestas', 'otra vez en visto'], ['echo de menos mi casa', 'me acuerdo mucho del pueblo'], ['deberíamos ahorrar', 'este mes no llego a fin de mes']]),
  ...pairs('ja', 'near', [
    ['妹が6月に結婚するんだ', '妹の結婚式なに着る？'], ['また鍵なくした', '私の鍵見なかった？'], ['寿司好き？', '今夜寿司どう？'], ['大家が家賃上げるって', '家賃また上がった、むかつく'], ['サーフィン習いたい', 'サーフィン教室申し込んだ！'],
    ['猫アレルギーかも', '猫に嫌われてる気がする'], ['ライブのチケット売り切れてた', 'ライブのチケット2枚取れた、来る？'], ['腰が痛すぎる', '腰痛でやる気出ない'], ['あのワインなんて名前だっけ', 'この前のワイン持ってきて'], ['今日のカウンセリングきつかった', 'カウンセリング終わったとこ'],
  ]),
  ...pairs('ja', 'far', [['月曜きらい', '明日からまた会社か'], ['全然返事くれないよね', 'また既読無視？'], ['ホームシックかも', '実家が恋しい'], ['貯金しないとね', '今月お金ない']]),
];

export type MomentMethod = 'latest' | 'words' | 'bm25-runs' | 'product';
export const MOMENT_METHODS: readonly MomentMethod[] = ['latest', 'words', 'bm25-runs', 'product'];

const ANSWERS: Record<Lang, string> = { en: 'tell me everything', es: 'cuéntamelo todo', ja: 'ぜんぶ聞かせて' };

/** `size` everyday exchanges, one every two hours, with the planted one somewhere in the first
 *  nine tenths. Returns the chat and the id of the planted message. */
export function plantedChat(lang: Lang, size: number, seed: number, planted?: string): { messages: Message[]; id: string } {
  const r = rng(seed);
  const them = makeWriter(lang, seed + 1);
  const me = makeWriter(lang, seed + 2);
  const at = planted === undefined ? -1 : r.below(Math.floor(size * 0.9));
  const messages: Message[] = [];
  let id = '';
  const say = (ts: number, sender: string, text: string): void => { messages.push({ ts, iso: new Date(ts).toISOString().slice(0, 19), sender, text, kind: 'text' }); };
  for (let i = 0; i < size; i++) {
    const t = Date.UTC(2024, 0, 1) + i * 5 * 3_600_000;
    const day = Math.floor((i * 5) / 24);
    if (i === at) id = `m${messages.length}`;
    say(t, 'Them', i === at ? (planted as string) : them.write(day));
    say(t + 180_000, 'Me', i === at ? ANSWERS[lang] : me.write(day));
  }
  say(Date.UTC(2024, 0, 1) + size * 5 * 3_600_000, 'Them', 'ok');
  return { messages, id };
}

const wordSet = (t: string): string[] => [...new Set(piecesOf(t))];
/** Words and every run of four characters in them (three in Japanese). */
const runSet = (t: string): string[] => [...new Set((foldForSearch(t).match(/[\p{L}\p{N}ー]+/gu) ?? []).flatMap((word) => {
  const c = [...word];
  const n = /[\u3040-\u30ff\u3400-\u9fff]/.test(word) ? 3 : 4;
  return [`${word} `, ...c.slice(n - 1).map((_, i) => c.slice(i, i + n).join('')), ...(n === 3 ? piecesOf(word) : [])];
}))];

/** The three ids a method brings back. */
export function retrieve(method: MomentMethod, messages: readonly Message[], query: string): string[] {
  if (method === 'product') return findSimilarMoments(messages, query, { me: 'Me' }).map((m) => m.id);
  const pieces = method === 'bm25-runs' ? runSet : wordSet;
  const docs = messages.flatMap((m, i) => (m.sender === 'Them' && i + 1 < messages.length ? [{ id: `m${i}`, words: pieces(m.text) }] : []));
  if (method === 'latest') return docs.slice(-3).map((d) => d.id);
  const q = pieces(query);
  const score = new Array<number>(docs.length).fill(0);
  if (method === 'words') docs.forEach((d, i) => { const both = d.words.filter((w) => q.includes(w)).length; score[i] = both / (q.length + d.words.length - both || 1); });
  else {
    const mean = docs.reduce((s, d) => s + d.words.length, 0) / docs.length;
    for (const w of q) {
      const has = docs.map((d) => d.words.includes(w));
      const df = has.filter(Boolean).length;
      const idf = Math.log(1 + (docs.length - df + 0.5) / (df + 0.5));
      docs.forEach((d, i) => { if (has[i]) score[i]! += (idf * 2.2) / (1 + 1.2 * (0.4 + (0.6 * d.words.length) / mean)); });
    }
  }
  return score.map((s, i) => [s, i] as const).filter(([s]) => s > 0).sort((a, b) => b[0] - a[0] || b[1] - a[1]).slice(0, 3).map(([, i]) => (docs[i] as { id: string }).id);
}

export interface Recall { lang: Lang; kind: Pair['kind']; size: number; n: number; hits: Record<MomentMethod, number> }

export function recall(lang: Lang, kind: Pair['kind'], size: number, repeats: number, seed = 40): Recall {
  const mine = CHECKING.filter((p) => p.lang === lang && p.kind === kind);
  const hits: Record<MomentMethod, number> = { latest: 0, words: 0, 'bm25-runs': 0, product: 0 };
  let n = 0;
  mine.forEach((p, i) => {
    for (let k = 0; k < repeats; k++) {
      const { messages, id } = plantedChat(lang, size, seed + i * 100 + k, p.past);
      n++;
      for (const m of MOMENT_METHODS) if (retrieve(m, messages, p.now).includes(id)) hits[m]++;
    }
  });
  return { lang, kind, size, n, hits };
}

/** Chats that hold nothing like the message: how often the product still brings something. */
export function emptyHanded(lang: Lang, size: number, seed = 900): { n: number; something: number; examples: [string, string][] } {
  const out = { n: 0, something: 0, examples: [] as [string, string][] };
  [...CHOOSING, ...CHECKING].filter((p) => p.lang === lang).forEach((p, i) => {
    const { messages } = plantedChat(lang, size, seed + i);
    const got = findSimilarMoments(messages, p.now, { me: 'Me' });
    out.n++;
    if (got.length > 0) { out.something++; out.examples.push([p.now, (got[0] as { them: string }).them]); }
  });
  return out;
}
