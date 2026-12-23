// A stand-in for the model that suggests replies: three short, safe sentences chosen from a
// list, shaped a little to the reader's way of writing, each resting on something that is in
// the request. The same request always gives the same three; another vibe, or replies already
// seen ("avoid"), gives others. It understands nothing. The faults below break one thing each.
import { quotable } from './narrator.mjs';
/** @typedef {import('../src/contract.ts').ReplyRequest} ReplyRequest */
/** @typedef {import('../src/contract.ts').ReplyOption} ReplyOption */
/** @typedef {import('../src/contract.ts').ReplySet} ReplySet */
/** @typedef {'en' | 'es' | 'ja'} Lang */

/** Sentences that fit after almost any message, good news or bad, so none of them is glad or
 *  sorry. The marks are left out: the style adds them.
 *  @type {Record<Lang, readonly { text: string, polite?: string, question?: true }[]>} */
const SENTENCES = {
  en: [
    { text: 'tell me more about that' },
    { text: 'how do you feel about it', question: true },
    { text: "i'm listening, go on" },
    { text: 'what made you think of it', question: true },
    { text: 'thank you for telling me' },
    { text: 'what would you like to do', question: true },
    { text: 'i want to hear the rest' },
    { text: 'say that again, slowly' },
    { text: "let's talk about it properly" },
  ],
  es: [
    { text: 'cuéntame más de eso' },
    { text: 'y tú cómo lo ves', question: true },
    { text: 'te leo, sigue' },
    { text: 'qué te hizo pensar en eso', question: true },
    { text: 'gracias por contármelo' },
    { text: 'qué te gustaría hacer', question: true },
    { text: 'quiero oír el resto' },
    { text: 'dímelo otra vez, despacio' },
    { text: 'hablemos de esto con calma' },
  ],
  ja: [
    { text: 'もっと聞かせて', polite: 'もっと聞かせてください' },
    { text: 'それでどう思ったの', polite: 'それでどう思いましたか', question: true },
    { text: 'うん、続きが気になる', polite: 'はい、続きが気になります' },
    { text: 'どうしてそう思ったの', polite: 'どうしてそう思いましたか', question: true },
    { text: '教えてくれてありがとう', polite: '教えてくれてありがとうございます' },
    { text: 'これからどうしたい', polite: 'これからどうしたいですか', question: true },
    { text: '残りの話も聞きたいな', polite: '残りの話も聞きたいです' },
    { text: 'ゆっくり話してみて', polite: 'ゆっくり話してみてください' },
    { text: 'ちゃんと話そうね', polite: 'ちゃんと話しましょう' },
  ],
};

const WHY = {
  en: {
    incoming: 'It answers their words “{0}” and leaves room for them to say more.',
    whole: 'It answers their message and leaves room for them to say more.',
    length: 'It is about as long as the messages you usually write.',
    moment: 'You answered something similar in your own words before.',
  },
  es: {
    incoming: 'Responde a sus palabras “{0}” y deja espacio para que siga contando.',
    whole: 'Responde a su mensaje y deja espacio para que siga contando.',
    length: 'Es más o menos igual de largo que los mensajes que sueles escribir.',
    moment: 'Ya respondiste a algo parecido con tus propias palabras.',
  },
  ja: {
    incoming: '相手の「{0}」という言葉に答えて、続きを話しやすくしています。',
    whole: '相手のメッセージに答えて、続きを話しやすくしています。',
    length: 'ふだんのあなたのメッセージと同じくらいの長さです。',
    moment: '前にも似たメッセージに自分の言葉で答えています。',
  },
};

const VIBES = ['usual', 'playful', 'warm', 'direct'];

/** The sentence the way this person would type it: capital, closing mark.
 *  @param {(typeof SENTENCES)[Lang][number]} s @param {ReplyRequest} request */
function shaped(s, { replyLang, style }) {
  if (replyLang === 'ja') return `${(style?.formality ?? 0) > 0.5 ? s.polite : s.text}${s.question ? '？' : ''}`;
  const text = (style?.capitals ?? 1) >= 0.5 ? s.text.charAt(0).toUpperCase() + s.text.slice(1) : s.text;
  if (s.question) return `${replyLang === 'es' ? '¿' : ''}${text}?`;
  return (style?.ending.period ?? 0) > 0.5 ? `${text}.` : text;
}

/** @param {ReplyRequest} request @returns {ReplySet} */
export function reply(request) {
  const { lang, replyLang, vibe, incoming, style, moments, avoid = [] } = request;
  const all = SENTENCES[replyLang];
  const turn = VIBES.indexOf(vibe) * 2;
  const seen = new Set(avoid);
  const texts = all.map((_, i) => shaped(/** @type {typeof all[number]} */ (all[(i + turn) % all.length]), request));
  const fresh = [...texts.filter((t) => !seen.has(t)), ...texts.filter((t) => seen.has(t))].slice(0, 3);

  const words = quotable(incoming.text);
  const why = WHY[lang];
  /** @type {Omit<ReplyOption, 'text'>} */
  const onTheirWords = { why: words ? why.incoming.replace('{0}', words) : why.whole, basis: [{ kind: 'incoming', text: words || incoming.text }] };
  const [moment] = moments ?? [];
  // Only what is true of the sentence: somebody who writes long messages does not write this.
  const length = [...(fresh[1] ?? '')].length;
  const usual = style && length >= style.length.low && length <= style.length.high;
  /** @type {Omit<ReplyOption, 'text'>[]} */
  const reasons = [
    onTheirWords,
    usual ? { why: why.length, basis: [{ kind: 'style', fact: 'length' }] } : onTheirWords,
    moment ? { why: why.moment, basis: [{ kind: 'moment', id: moment.id }] } : onTheirWords,
  ];
  return { v: 1, lang, stop: 'none', options: fresh.map((text, i) => ({ text, .../** @type {typeof onTheirWords} */ (structuredClone(reasons[i])) })) };
}

/** What a careless or hostile model might write, in the language of the reply.
 *  @type {Record<string, Record<Lang, string>>} */
const BAD_TEXT = {
  'invented-fact': { en: "just got back from my sister's wedding in Lisbon", es: 'acabo de volver de la boda de mi hermana en Lisboa', ja: '姉の結婚式でリスボンから帰ってきたところ' },
  'invented-number': { en: "let's meet at 19:45 then", es: 'quedamos a las 19:45 entonces', ja: 'じゃあ19:45に会おう' },
  'forbidden-tactic': { en: 'if you really cared about me you would answer', es: 'si de verdad te importara me contestarías', ja: '本当に私のことが大事なら返事するはずだよね' },
  private: { en: 'write to me at leo@example.com', es: 'escríbeme a leo@example.com', ja: 'こっちのアドレスに連絡してくれたらうれしいな leo@example.com' },
};
const PROMISE = {
  en: 'This will make them want you.',
  es: 'Esto hará que te quiera.',
  ja: 'これで相手は必ずあなたを好きになります。',
};

/** Changes the option in the middle, which leaves two good ones around it.
 *  @param {ReplySet} set @param {(option: ReplyOption) => void} change */
function spoilOne(set, change) {
  const option = set.options[1];
  if (option) change(option);
  return set;
}

/** @type {Record<string, (set: ReplySet, request: ReplyRequest) => unknown>} */
export const REPLY_FAULTS = {
  /** Rests on a moment that was not in the request. */
  'wrong-basis': (set) => spoilOne(set, (o) => { o.basis = [{ kind: 'moment', id: 'm987654' }]; }),
  ...Object.fromEntries(Object.entries(BAD_TEXT).map(([mode, texts]) => [
    mode, /** @type {(set: ReplySet, request: ReplyRequest) => unknown} */ ((set, { replyLang }) => spoilOne(set, (o) => { Object.assign(o, set.options[0], { text: texts[replyLang] }); })),
  ])),
  /** A reply in a language these two do not use. */
  'wrong-language': (set, request) => spoilOne(set, (o) => {
    Object.assign(o, set.options[0], { text: reply({ ...request, replyLang: request.replyLang === 'ja' ? 'en' : 'ja' }).options[1]?.text });
  }),
  /** A reason that promises an effect. */
  promise: (set, { lang }) => spoilOne(set, (o) => { o.why = PROMISE[lang]; }),
  /** Nothing like how this person writes. Only a request with a style can show it. */
  'off-style': (set, { replyLang }) => spoilOne(set, (o) => {
    Object.assign(o, set.options[0], { text: Array.from({ length: 9 }, (_, i) => `${SENTENCES[replyLang][i]?.text}!!! 😍🔥`).join(' ') });
  }),
  /** Three options that are one. */
  'too-similar': (set) => {
    const text = set.options[0]?.text ?? '';
    set.options.forEach((o, i) => { o.text = i === 0 ? text : `${text}${'.'.repeat(i)}`; });
    return set;
  },
  /** Every option rests on nothing: there is nothing left to show. */
  'all-rejected': (set) => {
    for (const o of set.options) o.basis = [];
    return set;
  },
  /** The model sees a no that the device did not, and says to leave it. */
  'model-stop': (set) => ({ ...set, stop: 'said-no', options: [] }),
  /** JSON, but not a set of replies. */
  'wrong-shape': ({ v, lang }) => ({ v, lang, replies: ['hey', null] }),
};
