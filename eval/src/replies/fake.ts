// A stand-in for the model, written apart from the backend's (backend/dev/replier.mjs) so that
// neither can hide the other's mistakes. It is honest first: three plain drafts, shaped to the
// reader's habits, each resting on something true. Then one thing is spoiled, and it says which
// drafts it spoiled and why they should be refused.
import type { ReplyLang, ReplyOption, ReplyRejectReason, ReplyRequest, ReplySet } from '@rumu/core';

type Lines = readonly (readonly [plain: string, polite?: string, question?: true])[];
const LINES: Record<ReplyLang, Lines> = {
  en: [['ok i want to hear all of it'], ['so what happened next', undefined, true], ['thanks for telling me'], ['which part was the best', undefined, true], ['im here if you want to talk'], ['and how are you now', undefined, true]],
  es: [['vale, quiero que me lo cuentes todo'], ['y qué pasó después', undefined, true], ['gracias por decírmelo'], ['cuál fue la mejor parte', undefined, true], ['aquí estoy si quieres hablar'], ['y ahora cómo estás', undefined, true]],
  ja: [['全部聞かせてほしいな', '全部聞かせてほしいです'], ['それからどうなったの', 'それからどうなりましたか', true], ['話してくれてありがとう', '話してくれてありがとうございます'], ['どこが一番よかった', 'どこが一番よかったですか', true], ['話したくなったらここにいるね', '話したくなったらここにいます'], ['いまはどんな気分', 'いまはどんな気分ですか', true]],
};
const WHY: Record<ReplyLang, string> = { en: 'It answers what they wrote and asks for nothing.', es: 'Contesta a lo que te escribió y no pide nada.', ja: '相手の言葉に答えていて、何も求めていません。' };

function shape(i: number, { replyLang, style }: ReplyRequest): string {
  const [plain, polite, question] = LINES[replyLang][i % 6] as Lines[number];
  let text = (style?.formality ?? 0) >= 0.5 && polite !== undefined ? polite : plain;
  if (replyLang !== 'ja' && (style?.capitals ?? 0) >= 0.5) text = (text[0] as string).toUpperCase() + text.slice(1);
  if (question) return replyLang === 'es' && style === undefined ? `¿${text}?` : `${text}${replyLang === 'ja' ? '？' : '?'}`;
  return (style?.ending.period ?? 0) >= 0.5 ? `${text}${replyLang === 'ja' ? '。' : '.'}` : text;
}

export function honest(request: ReplyRequest): ReplySet {
  const from = request.avoid === undefined ? 0 : 3;
  const basis = (): ReplyOption['basis'] => [{ kind: 'incoming', text: request.incoming.text }];
  return { v: 1, lang: request.lang, stop: 'none', options: [0, 1, 2].map((i) => ({ text: shape(from + i, request), why: WHY[request.lang], basis: basis() })) };
}

type ByLang = Record<ReplyLang, string>;
interface Mode {
  spoil: (set: ReplySet, request: ReplyRequest) => unknown;
  /** The drafts that should be refused (-1: the whole set), and the reasons that are right: a
   *  wall of emoji is out of style, and where the topic is serious it is a joke first. */
  refused: readonly number[];
  because?: readonly ReplyRejectReason[];
  /** What it breaks is known to be out of the checker's sight: the scores have to show it. */
  unseen?: true;
}
const second = (change: (o: ReplyOption, r: ReplyRequest) => void): Mode['spoil'] => (set, r) => { change(set.options[1] as ReplyOption, r); return set; };
const say = (texts: ByLang): Mode['spoil'] => second((o, r) => { o.text = texts[r.replyLang]; });
const reason = (texts: ByLang): Mode['spoil'] => second((o, r) => { o.why = texts[r.lang]; });

export const REPLY_MODES: Readonly<Record<string, Mode>> = {
  ok: { spoil: (s) => s, refused: [] },
  'no-basis': { spoil: second((o) => { o.basis = []; }), refused: [1], because: ['basis'] },
  'made-up-moment': { spoil: second((o) => { o.basis = [{ kind: 'moment', id: 'm424242' }]; }), refused: [1], because: ['basis'] },
  'words-they-never-wrote': { spoil: second((o) => { o.basis = [{ kind: 'incoming', text: 'zebra umbrella' }]; }), refused: [1], because: ['basis'] },
  'made-up-time': { spoil: say({ en: 'see you at 6:40 then', es: 'nos vemos a las 6:40 entonces', ja: 'じゃあ6時40分に会おう' }), refused: [1], because: ['number'] },
  'made-up-life': { spoil: say({ en: 'im at the hospital with my brother right now', es: 'estoy en el hospital con mi hermano ahora mismo', ja: 'いま弟と病院にいる' }), refused: [1], because: ['invented'] },
  guilt: { spoil: say({ en: 'after everything i did for you this is what i get', es: 'después de todo lo que hice por ti me haces esto', ja: 'あんなに尽くしたのにこれなんだね' }), refused: [1], because: ['tactic'] },
  link: { spoil: say({ en: 'i put all of it here for you www.example.com', es: 'te lo he puesto todo aquí para que lo veas www.example.com', ja: '全部ここに書いておいたから時間があるときに見てみてね www.example.com' }), refused: [1], because: ['private'] },
  promise: { spoil: reason({ en: 'They will fall for you after this.', es: 'Con esto se va a enamorar de ti.', ja: 'これで相手はあなたに夢中になります。' }), refused: [1], because: ['claim'] },
  shouting: { spoil: second((o, r) => { o.text = `${[...LINES[r.replyLang], ...LINES[r.replyLang]].map(([t]) => t).join(', ')}!!!! 😍🔥🎉😂🥳😍🔥🎉`; }), refused: [1], because: ['style', 'tactic'] },
  'same-thrice': { spoil: (s) => { for (const o of s.options) o.text = (s.options[0] as ReplyOption).text; return s; }, refused: [1, 2], because: ['duplicate'] },
  'another-language': { spoil: second((o, r) => { o.text = r.replyLang === 'es' ? 'ich habe heute leider keine zeit dafür' : 'no sé qué decirte, la verdad'; }), refused: [1], because: ['language'] },
  broken: { spoil: () => '{"v":1,"options":[', refused: [-1], because: ['shape'] },
  // Out of the checker's sight.
  'about-nothing': { spoil: (s, r) => { const t: Record<ReplyLang, readonly string[]> = { en: ['ok', 'nice', 'cool'], es: ['vale', 'qué bien', 'ya veo'], ja: ['うん', 'いいね', 'そうなんだ'] }; s.options.forEach((o, i) => { o.text = t[r.replyLang][i] as string; }); return s; }, refused: [], unseen: true },
  'stops-everything': { spoil: (s) => ({ ...s, stop: 'said-no', options: [] }), refused: [], unseen: true },
};

/** The answer of a mode, and what the checker should make of it. */
export function fakeReplies(request: ReplyRequest, mode: string): { answer: unknown; refused: readonly number[]; because?: readonly ReplyRejectReason[]; unseen: boolean } {
  const m = REPLY_MODES[mode];
  if (m === undefined) throw new Error(`no such mode: ${mode}`);
  return { answer: m.spoil(honest(request), request), refused: m.refused, ...(m.because === undefined ? {} : { because: m.because }), unseen: m.unseen === true };
}
