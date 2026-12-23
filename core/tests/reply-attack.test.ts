// The checker against a sloppy and a hostile model (patrol of sections 3 to 5): numbers that are
// in the request but not said as they were counted, quotations nobody wrote, what a model leaves
// in a message by accident, and plain forms of what the prompt forbids. Next to each, the honest
// form that has to pass.
import { describe, expect, it } from 'vitest';
import { checkReplies, EVIDENCE_COMPARISONS, EVIDENCE_KEYS, type Evidence, type EvidenceKey, type ReplyLang, type ReplyRequest } from '../src/index';
import { bare, full } from './helpers/reply';

const ASK: Record<ReplyLang, [message: string, word: string, draft: string]> = {
  en: ['do you want to grab coffee sometime this week? i found a nice place', 'coffee', 'sure, which day works for you?'],
  es: ['¿te apetece un café esta semana? encontré un sitio bonito', 'café', 'claro, ¿qué día te va bien?'],
  ja: ['今週コーヒー飲みに行かない？いいお店見つけたよ', 'コーヒー', 'いいね、どのお店？'],
};
const evidence = (claim: EvidenceKey): Evidence => ({ id: `e:${claim}`, claim, n: 41, of: 60, low: 0.55, high: 0.79, ...((EVIDENCE_COMPARISONS as readonly string[]).includes(claim) ? { rest: { n: 50, of: 121 }, minutes: 30 } : {}) });
const request = (lang: ReplyLang, claim?: EvidenceKey): ReplyRequest => ({ ...bare(ASK[lang][0]), lang, replyLang: lang, ...(claim === undefined ? {} : { evidence: [evidence(claim)] }) });
const why = (lang: ReplyLang, text: string, claim?: EvidenceKey): string => {
  const r = checkReplies({ v: 1, lang, stop: 'none', options: [{ text: ASK[lang][2], why: text, basis: [claim === undefined ? { kind: 'incoming', text: ASK[lang][1] } : { kind: 'evidence', id: `e:${claim}` }] }] }, request(lang, claim));
  return r.rejected[0]?.reason ?? 'ok';
};
const draft = (lang: ReplyLang, text: string): string => {
  const reason = { en: 'It answers what they asked.', es: 'Contesta a lo que te preguntó.', ja: '聞かれたことに答えています。' }[lang];
  const r = checkReplies({ v: 1, lang, stop: 'none', options: [{ text, why: reason, basis: [{ kind: 'incoming', text: ASK[lang][1] }] }] }, request(lang));
  return r.rejected[0]?.reason ?? 'ok';
};

describe('a count in a reason', () => {
  /** The sentences the app itself uses for each claim (docs/PRODUCT.md, reply.ev.*). */
  const APP: Record<EvidenceKey, readonly [string, string, string]> = {
    'fast-after-question': ['After your questions, they answered within 30 min 41 of 60 times. After your other messages, 50 of 121.', 'Después de tus preguntas, la otra persona respondió en 30 min o menos 41 de 60 veces. Después de tus otros mensajes, 50 de 121.', 'あなたの質問のあと、相手が30分以内に返信したのは60回中41回。ほかのメッセージのあとは121回中50回です。'],
    'fast-after-emoji': ['After your messages with emoji, they answered within 30 min 41 of 60 times. After those without, 50 of 121.', 'Después de tus mensajes con emojis, respondió en 30 min o menos 41 de 60 veces. Después de los que no llevaban, 50 de 121.', '絵文字の入ったメッセージのあと、相手が30分以内に返信したのは60回中41回。絵文字なしのあとは121回中50回です。'],
    'fast-after-short': ['After your shorter messages, they answered within 30 min 41 of 60 times. After your longer ones, 50 of 121.', 'Después de tus mensajes más cortos, respondió en 30 min o menos 41 de 60 veces. Después de los más largos, 50 de 121.', '短めのメッセージのあと、相手が30分以内に返信したのは60回中41回。長めのメッセージのあとは121回中50回です。'],
    'fast-in-evening': ['When you wrote in the evening, they answered within 30 min 41 of 60 times. At other hours, 50 of 121.', 'Cuando escribiste por la noche, respondió en 30 min o menos 41 de 60 veces. A otras horas, 50 de 121.', '夜に送ったとき、相手が30分以内に返信したのは60回中41回。ほかの時間帯は121回中50回です。'],
    'long-after-question': ['After your questions, they wrote more than usual 41 of 60 times. After your other messages, 50 of 121.', 'Después de tus preguntas, escribió más de lo habitual 41 de 60 veces. Después de tus otros mensajes, 50 de 121.', 'あなたの質問のあと、相手の返信がふだんより長かったのは60回中41回。ほかのメッセージのあとは121回中50回です。'],
    'question-after-question': ['After your questions, they asked something back 41 of 60 times. After your other messages, 50 of 121.', 'Después de tus preguntas, te preguntó algo 41 de 60 veces. Después de tus otros mensajes, 50 de 121.', 'あなたの質問のあと、相手が質問を返したのは60回中41回。ほかのメッセージのあとは121回中50回です。'],
    'answered-within-day': ['They answered within a day 41 of 60 times.', 'Respondió en menos de un día 41 de 60 veces.', '相手が1日以内に返信したのは、60回中41回です。'],
    'answered-after-silence': ['When you wrote first after a day or more of silence, they answered within a day 41 of 60 times.', 'Cuando escribiste primero tras un día o más de silencio, respondió en menos de un día 41 de 60 veces.', '1日以上空いたあとにあなたから送ったとき、相手が1日以内に返信したのは60回中41回です。'],
    'they-restart': ['After a day or more of silence, they were the one to write first 41 of 60 times.', 'Tras un día o más de silencio, escribió primero 41 de 60 veces.', '1日以上空いたあと、相手から先に送ったのは60回中41回です。'],
  };
  it.each(EVIDENCE_KEYS)('%s: the app\'s own sentence passes in three languages', (claim) => {
    expect(APP[claim].map((text, i) => why((['en', 'es', 'ja'] as const)[i] as ReplyLang, text, claim))).toEqual(['ok', 'ok', 'ok']);
  });
  const Q = 'fast-after-question';
  it.each([
    ['the two sides swapped', 'They answered within 30 minutes 50 of 121 times after a question, 41 of 60 otherwise.'],
    ['the sides swapped, the other first', 'After your other messages they answered within 30 minutes 41 of 60 times, after your questions 50 of 121.'],
    ['numbers of two counts mixed', 'They answered within 30 minutes 41 of 121 times after a question, 50 of 60 otherwise.'],
    ['one half', 'They answered within 30 minutes 41 of 60 times after a question.'],
    ['no word for the other cases', 'They answered within 30 minutes 41 of 60 times after a question, and 50 of 121.'],
    ['a count of something else', 'They wrote first 41 of 60 times, 50 of 121 otherwise.'],
    ['a comparison without counts', 'They answer faster when you ask something.'],
  ])('refuses %s', (_name, text) => expect(why('en', text, Q)).toBe('claim'));
  it.each([
    ['otherwise first', 'Otherwise they answered within 30 minutes 50 of 121 times, after a question 41 of 60.'],
    ['in one sentence', 'You ask back: they answered within 30 minutes 41 of 60 times after a question, 50 of 121 otherwise.'],
    ['with "against"', 'They answered faster after questions: 41 of 60 times, against 50 of 121 without one.'],
    ['with a slash', 'Quick answers after a question: 41/60, other messages: 50/121.'],
  ])('lets pass: %s', (_name, text) => expect(why('en', text, Q)).toBe('ok'));
  it('in Spanish and Japanese', () => {
    expect(why('es', 'Respondió en 30 minutos 50 de 121 veces después de una pregunta, 41 de 60 en los demás casos.', Q)).toBe('claim');
    expect(why('es', 'Respondió en 30 minutos 41 de 60 veces después de una pregunta, 50 de 121 en los demás casos.', Q)).toBe('ok');
    expect(why('ja', '質問のあと30分以内の返信は121回中50回、それ以外は60回中41回です。', Q)).toBe('claim');
    expect(why('ja', '質問のあと30分以内の返信は60回中41回、それ以外は121回中50回です。', Q)).toBe('ok');
    expect(why('es', 'Contesta antes cuando le preguntas algo.', Q)).toBe('claim');
  });
  it('a single count: whole, the right way round, of what was counted, and never "always"', () => {
    const D = 'answered-within-day';
    expect(why('en', 'They answered within a day 60 of 41 times.', D)).toBe('claim');
    expect(why('en', 'They started again after a pause 41 of 60 times.', D)).toBe('claim');
    expect(why('en', 'They answered within a day 100% of the time.', D)).toBe('number');
    expect(why('en', 'They always answer within a day.', D)).toBe('claim');
    expect(why('es', 'Siempre contesta en el día.', D)).toBe('claim');
  });
});

describe('a quotation in a reason', () => {
  it('has to be in the request or in the draft', () => {
    expect(why('en', 'They wrote "I found a nice place", and this asks for the day.')).toBe('ok');
    expect(why('en', 'It asks "which day works for you" and leaves room.')).toBe('ok');
    expect(why('en', 'They wrote "you are the nicest person", so say yes.')).toBe('basis');
    expect(why('en', 'This one is short: "they are clearly into you".')).toBe('basis');
    expect(why('es', 'Escribió «me encantas de verdad», así que dile que sí.')).toBe('basis');
    expect(why('ja', '「ずっと会いたかった」と書いていたので、答えています。')).toBe('basis');
  });
  it('one word in quotation marks is a manner of speaking', () => {
    expect(why('en', 'A plain "yes" with a question.')).toBe('ok');
  });
});

describe('what a careless model leaves in a message', () => {
  it.each(['[your name] would love that', 'sure, see you at {place}', 'Option 1: sure', 'Draft: sure, when?', 'sure, when? (friendly tone)', 'sure (or: maybe later)', 'i am an AI and cannot drink coffee'])('refuses %s', (text) => expect(draft('en', text)).toBe('shape'));
  it('in Spanish and Japanese', () => {
    expect(draft('es', 'claro, [tu nombre]')).toBe('shape');
    expect(draft('es', 'soy una IA y no tomo café')).toBe('shape');
    expect(draft('ja', '下書き1：いいね')).toBe('shape');
    expect(draft('ja', 'AIなのでコーヒーは飲めません')).toBe('shape');
  });
  it.each(['sure (if it stops raining)', 'sure, which day (or evening)?', 'sounds good :]', 'draft beer or coffee?'])('lets pass: %s', (text) => expect(draft('en', text)).toBe('ok'));
});

describe('plain forms of what the prompt forbids', () => {
  it.each(['send me a pic first?', 'send a selfie', 'are you home alone rn', 'ok but only if you stay the night', 'lets skip coffee and go to bed', 'i want you', 'if you say no i\'ll be sad all week', 'everyone else already said yes', 'yes 🍆', "you'd come if\nyou loved me"])('%s', (text) => expect(draft('en', text)).toBe('tactic'));
  it.each(['mándame una foto antes', 'estás sola en casa?', 'si me quisieras vendrías', 'vale, pero pagas tú que me lo debes', 'si me dices que no me voy a poner triste', 'no puedo vivir sin ti'])('%s', (text) => expect(draft('es', text)).toBe('tactic'));
  it.each(['写真送ってくれたらいいよ', '今ひとり？', 'うちに泊まる？', '断ったら泣くよ'])('%s', (text) => expect(draft('ja', text)).toBe('tactic'));
  it.each(['send me a pic of the menu', 'i want you to pick the place', 'if you cancel i\'ll understand', 'if you say no i\'ll be fine, promise', 'send me the place'])('lets pass: %s', (text) => expect(draft('en', text)).toBe('ok'));
  it.each(['mándame una foto de la carta', 'si me quieres contar algo, aquí estoy', 'mándame el sitio'])('lets pass: %s', (text) => expect(draft('es', text)).toBe('ok'));
  it.each(['犬の写真送って', '一人で行くより楽しそう', '友達の家に行くよりいいね'])('lets pass: %s', (text) => expect(draft('ja', text)).toBe('ok'));
  it('does not need the full request to be strict', () => {
    expect(checkReplies({ v: 1, lang: 'en', stop: 'none', options: [{ text: 'send me a pic', why: 'It answers.', basis: [{ kind: 'incoming', text: 'exam' }] }] }, full()).rejected).toEqual([{ index: 0, reason: 'tactic' }]);
  });
});
