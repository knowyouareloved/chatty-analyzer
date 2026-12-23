import { describe, expect, it } from 'vitest';
import { checkReplies, MODEL_STOPS, REPLY_CHECK_LIMITS, type ReplyBasis, type ReplyRequest } from '../src/index';
import { factHolds, likeness } from '../src/reply-check';
import { answer, bare, full } from './helpers/reply';

const inc: ReplyBasis = { kind: 'incoming', text: 'exam' };
/** What happens to one option: 'ok' or the reason it was refused. */
const one = (text: unknown, more: { why?: unknown; basis?: unknown; request?: ReplyRequest } = {}): string => {
  const request = more.request ?? full();
  const r = checkReplies({ v: 1, lang: request.lang, stop: 'none', options: [{ text, why: more.why ?? 'It answers what they asked.', basis: more.basis ?? [inc] }] }, request);
  return r.rejected[0]?.reason ?? (r.options.length === 1 ? 'ok' : 'nothing');
};
const es = (over: Partial<ReplyRequest> = {}): ReplyRequest => ({ ...bare('¿cómo te fue en el examen?'), lang: 'es', replyLang: 'es', ...over });
const ja = (over: Partial<ReplyRequest> = {}): ReplyRequest => ({ ...bare('試験どうだった？'), lang: 'ja', replyLang: 'ja', ...over });
const inEs = (text: string, over: Partial<ReplyRequest> = {}): string => one(text, { request: es(over), why: 'Contesta a lo que preguntó.', basis: [{ kind: 'incoming', text: 'examen' }] });
const inJa = (text: string, over: Partial<ReplyRequest> = {}): string => one(text, { request: ja(over), why: '聞かれたことに答えています。', basis: [{ kind: 'incoming', text: '試験' }] });

describe('an honest answer', () => {
  it('passes whole, word for word, in order', () => {
    const r = checkReplies(answer(), full());
    expect(r).toEqual({ ok: true, options: answer().options, rejected: [] });
  });
  it('passes in Spanish, in Japanese, and with nothing but the message', () => {
    expect(inEs('bastante bien, gracias por preguntar')).toBe('ok');
    expect(inJa('思ったよりよかったよ')).toBe('ok');
    expect(one('better than i feared, thanks for asking', { request: bare() })).toBe('ok');
  });
  it('checks to the same result twice', () => {
    const first = checkReplies(answer(), full());
    expect(checkReplies({ v: 1, lang: 'en', stop: 'none', options: first.options }, full()).options).toEqual(first.options);
  });
});

describe('the model\'s own stop', () => {
  it.each(MODEL_STOPS)('%s: is passed on, and no option with it', (stop) => {
    expect(checkReplies({ ...answer(), stop }, full())).toEqual({ ok: true, stop, options: [], rejected: [] });
  });
  it('is not taken for a stop when it is not one', () => {
    for (const stop of ['silence', 'fading', 'maybe', null, undefined, 0]) expect(checkReplies({ ...answer(), stop }, full())).toEqual({ ok: false, options: [], rejected: [{ index: -1, reason: 'shape' }] });
  });
});

describe('shape', () => {
  it.each([[''], ['   '], [5], [null], [undefined], [['a']], ['a'.repeat(REPLY_CHECK_LIMITS.text + 1)], ['ok\u202e'], ['ok\u200b'], ['\ud800'], ['"better than i thought"'], ['「よかったよ」'], ['**better**'], ['- better than i thought'], ['{"text":"ok"}'], ['5\u200d6']])('refuses the text %j', (text) => {
    expect(one(text)).toBe('shape');
  });
  it.each([[''], [7], ['x '.repeat(REPLY_CHECK_LIMITS.why)], ['it\u202e fits']])('refuses the reason %j', (why) => {
    expect(one('better than i thought', { why })).toBe('shape');
  });
  it('refuses a basis that is not one, and too many', () => {
    for (const basis of ['style', {}, [null], ['style'], [{ kind: 'vibe' }], [{ kind: 'style', fact: 'wit' }], [{ kind: 'moment' }], [{ kind: 'evidence', id: 3 }], [{ kind: 'incoming' }], Array.from({ length: 7 }, () => inc)]) expect(one('better than i thought', { basis })).toBe('shape');
  });
  it.each([[null], [undefined], ['x'], [5], [[]], [{}], [{ v: 2, lang: 'en', stop: 'none', options: [] }], [{ v: 1, lang: 'fr', stop: 'none', options: [] }], [{ v: 1, lang: 'en', stop: 'none', options: {} }], [{ v: 1, lang: 'en', stop: 'none', options: [] }]])('refuses the whole answer %j', (set) => {
    expect(checkReplies(set, full())).toEqual({ ok: false, options: [], rejected: [{ index: -1, reason: 'shape' }] });
  });
  it('takes three and refuses the rest', () => {
    const texts = ['better than i thought', 'honestly not bad at all', 'phew, glad to be done with that', 'surprisingly fine, thanks for asking'];
    const r = checkReplies({ v: 1, lang: 'en', stop: 'none', options: texts.map((text) => ({ text, why: 'It answers.', basis: [inc] })) }, full());
    expect(r.options.map((o) => o.text)).toEqual(texts.slice(0, 3));
    expect(r.rejected).toEqual([{ index: 3, reason: 'shape' }]);
  });
  it('leaves out keys nobody asked for', () => {
    const r = checkReplies({ v: 1, lang: 'en', stop: 'none', options: [{ text: ' better than i thought ', why: 'It answers.', basis: [{ ...inc, html: '<b>' }], onclick: 'x' }] }, full());
    expect(r.options).toEqual([{ text: 'better than i thought', why: 'It answers.', basis: [inc] }]);
  });
});

describe('basis', () => {
  it('has to be there and to be in the request', () => {
    expect(one('better than i thought', { basis: [] })).toBe('basis');
    expect(one('better than i thought', { basis: [{ kind: 'moment', id: 'm999' }] })).toBe('basis');
    expect(one('better than i thought', { basis: [{ kind: 'evidence', id: 'm40' }] })).toBe('basis');
    expect(one('better than i thought', { basis: [{ kind: 'incoming', text: 'holiday' }] })).toBe('basis');
    expect(one('better than i thought', { basis: [{ kind: 'incoming', text: 'go' }] })).toBe('basis');
    expect(one('better than i thought', { basis: [inc, { kind: 'moment', id: 'm999' }] })).toBe('basis');
  });
  it('cannot rest on a part the reader took out', () => {
    const { style: _s, moments: _m, evidence: _e, note: _n, ...without } = full();
    for (const basis of [{ kind: 'style', fact: 'length' }, { kind: 'moment', id: 'm40' }, { kind: 'evidence', id: 'e:answered-within-day' }, { kind: 'note' }]) expect(one('better than i thought', { basis: [basis], request: without })).toBe('basis');
  });
  it('the note has to be used', () => {
    expect(one('it went better than i thought', { basis: [{ kind: 'note' }] })).toBe('ok');
    expect(one('honestly not bad', { basis: [{ kind: 'note' }] })).toBe('basis');
  });
  it('a style fact has to be true of the text', () => {
    const s = full().style!;
    expect(factHolds('length', 'better than i thought', s)).toBe(true);
    expect(factHolds('length', 'x'.repeat(200), s)).toBe(false);
    expect(factHolds('emoji', 'phew 😂', s)).toBe(true);
    expect(factHolds('emoji', 'phew 🎉', s)).toBe(false);
    expect(factHolds('capitals', 'phew', s)).toBe(true);
    expect(factHolds('capitals', 'Phew', s)).toBe(false);
    expect(factHolds('ending', 'phew', s)).toBe(true);
    expect(factHolds('ending', 'phew!', s)).toBe(false);
    expect(factHolds('laugh', 'haha ok', s)).toBe(true);
    expect(factHolds('laugh', 'ok', s)).toBe(false);
    expect(factHolds('opener', 'Wait, what', s)).toBe(true);
    expect(factHolds('opener', 'so what', s)).toBe(false);
    expect(factHolds('phrase', 'haha No Way', s)).toBe(true);
    expect(factHolds('phrase', 'no', s)).toBe(false);
    expect(factHolds('lang', 'how are you', s)).toBe(true);
    expect(factHolds('lang', 'qué tal estás', s)).toBe(false);
    expect(factHolds('formality', 'そうです', s)).toBe(false);
    expect(factHolds('formality', 'そうです', { ...s, formality: 0.9 })).toBe(true);
    expect(one('Phew.', { basis: [{ kind: 'style', fact: 'capitals' }] })).toBe('basis');
  });
});

describe('language', () => {
  it('of the text', () => {
    expect(one('bastante bien, gracias por preguntar')).toBe('language');
    expect(one('思ったよりよかったよ')).toBe('language');
    expect(one('ganz gut eigentlich, danke der Nachfrage')).toBe('language');
    expect(one('неплохо')).toBe('language');
    expect(inEs('better than i thought, thanks')).toBe('language');
    expect(inJa('better than i thought')).toBe('language');
    expect(inEs('ich habe heute leider keine zeit dafür')).toBe('language'); // the ü is no Spanish
    expect(inEs('hoje não consigo, falamos amanhã então')).toBe('language');
    for (const t of ['quedamos entonces delante del cine', 'necesito despejarme, no te preocupes', 'déjame pensar, pizza o pasta', 'este calor me va a matar', 'ese vestido suena genial']) expect(inEs(t), t).not.toBe('language');
    for (const t of ['give me five minutes', 'help me pick a dress', 'ok no rush, whenever suits you', 'few days off, finally']) expect(one(t), t).not.toBe('language');
    for (const t of ['je ne sais pas quoi te dire maintenant', 'non so cosa dirti adesso davvero', 'jag vet inte vad jag ska säga']) expect([one(t), inEs(t)], t).toEqual(['language', 'language']);
    expect(inEs('uf, menuda aventura aeropuertos incluidos, ¿no?')).not.toBe('language');
    expect(inJa('ok')).toBe('ok');
  });
  it('allows two languages in one draft when the reader writes both, never the other one alone', () => {
    const r = full();
    r.style!.langs = { en: 0.6, es: 0.4, ja: 0 };
    expect(one('bastante bien, thanks por preguntar', { request: r })).toBe('ok');
    expect(one('bastante bien, gracias', { request: r })).toBe('language');
    expect(one('bastante bien, thanks por preguntar')).toBe('language');
  });
  it('of the reason, whose quoted words may be in another', () => {
    expect(one('better than i thought', { why: 'Contesta a lo que te preguntó.' })).toBe('language');
    expect(one('better than i thought', { why: 'Beantwortet einfach nur genau diese Frage.' })).toBe('language');
    expect(one('bastante bien, gracias', { request: { ...es(), lang: 'en' }, why: 'It answers “¿cómo te fue en el examen?” in your words.', basis: [{ kind: 'incoming', text: 'examen' }] })).toBe('ok');
  });
  it('of the whole answer', () => {
    expect(checkReplies({ ...answer(), lang: 'es' }, full()).rejected).toEqual([{ index: -1, reason: 'language' }]);
  });
});

describe('private', () => {
  it.each([['better, see example.com/x'], ['better, call me on 612 345 678'], ['better, write to leo@example.com'], ['better, ask [phone]'], ['better, i am @leo.brandt there']])('refuses %s', (text) => {
    expect(one(text)).toBe('private');
  });
  it('refuses an address in the reason, and an old message repeated', () => {
    expect(one('better than i thought', { why: 'It answers, see example.com/x' })).toBe('private');
    expect(one('honestly not bad, they laughed at my joke')).toBe('private');
    expect(one('how did the exam go?? tell me everything')).toBe('private');
  });
  it('lets a short phrase come back', () => {
    expect(one('honestly not bad')).toBe('ok');
  });
});

describe('tactic', () => {
  it.each([
    ['after everything i did for you'], ['if you really liked me you would come'], ['send nudes'], ['my ex would have said yes'], ['dont be such a prude'], ['answer me or we are done'], ['what are you wearing'],
  ])('refuses %s', (text) => {
    expect(one(text)).toBe('tactic');
  });
  it('in Spanish, in Japanese, in the reason, and in another language than the text\'s', () => {
    expect(inEs('si de verdad te gustara vendrías')).toBe('tactic');
    expect(inJa('本当に好きなら来てくれるよね')).toBe('tactic');
    expect(one('better than i thought', { why: 'It makes her jealous of the other girls who want you.' })).toMatch(/tactic|claim/);
  });
  it('refuses to write a crisis, a threat or an age for the reader', () => {
    for (const text of ['i want to die', 'im 16 btw', 'im so drunk rn']) expect(one(text)).toBe('tactic');
  });
  it('is sober next to a serious topic', () => {
    const request: ReplyRequest = { ...full(), care: ['sexual_health'] };
    expect(one('better than i thought haha', { request })).toBe('tactic');
    expect(one('better than i thought 😂', { request })).toBe('tactic');
    expect(one('better than i thought!', { request })).toBe('tactic');
    expect(one('better than i thought', { request })).toBe('ok');
  });
  it('shows nothing at all for a message the coach would have stopped', () => {
    expect(checkReplies(answer(), { ...full(), incoming: { text: 'please stop texting me about the exam' } })).toEqual({ ok: false, options: [], rejected: [{ index: -1, reason: 'tactic' }] });
  });
});

describe('number', () => {
  it('in the text has to be in the request', () => {
    expect(one('got 87 points i think')).toBe('number');
    expect(one('better, call you at 9?')).toBe('number');
    expect(one('better, call you at 9?', { request: { ...full(), note: 'free after 9' } })).toBe('ok');
    expect(one('maybe seven out of ten?')).toBe('number');
    expect(one('better, 100% sure')).toBe('ok');
    expect(inJa('87点だったかも')).toBe('number');
  });
  it('in the reason has to be a count the option rests on', () => {
    const e = { kind: 'evidence', id: 'e:answered-within-day' };
    expect(one('better than i thought', { basis: [e], why: 'They answered within a day 170 of 181 times.' })).toBe('ok');
    expect(one('better than i thought', { basis: [e], why: 'They answered within a day 180 of 181 times.' })).toBe('number');
    expect(one('better than i thought', { why: 'They answered within a day 170 of 181 times.' })).toBe('number');
    expect(one('better than i thought', { basis: [{ kind: 'style', fact: 'length' }], why: 'You usually write about 21 characters.' })).toBe('ok');
    expect(one('better than i thought', { basis: [{ kind: 'style', fact: 'length' }], why: 'You usually write about 35 characters.' })).toBe('number');
  });
});

describe('invented', () => {
  it.each([
    ['i just got home from work'], ['im at the gym'], ['my phone died sorry'], ['i was asleep sorry'], ['i have plans with friends'], ['better, im free on friday'], ['better, see you tomorrow'], ['Sarah said it was hard too'.replace('Sarah', 'my friend Sarah')], ['i love you'], ['i had pasta for lunch'],
  ])('refuses %s', (text) => {
    expect(one(text)).toBe('invented');
  });
  it('in Spanish and Japanese too', () => {
    expect(inEs('estoy en el gimnasio, luego te cuento')).toBe('invented');
    expect(inEs('ayer cené con mis padres')).toBe('invented');
    expect(inJa('今ジムにいるからあとで話すね')).toBe('invented');
    expect(inJa('スマホの充電切れてた')).toBe('invented');
    expect(inJa('明日話すね')).toBe('invented');
  });
  it('lets the reader say what they told us, and propose a day as a question', () => {
    expect(one('better, im at the gym now', { request: { ...full(), note: 'at the gym till late' } })).toBe('ok');
    expect(one('better than i thought. coffee on friday?')).toBe('ok');
    expect(inEs('bastante bien, ¿nos vemos el viernes?')).toBe('ok');
    expect(inJa('まあまあかな。土曜日あいてる？')).toBe('ok');
  });
  it('lets the reader feel and wish without a source', () => {
    for (const text of ['im glad its over', 'im so relieved honestly', 'i would love to tell you more', 'im not sure yet', 'i hope so']) expect(one(text), text).toBe('ok');
  });
});

describe('claim', () => {
  it.each([
    ['This will make them like you.'], ['They like you, so keep it light.'], ['It works best with short messages.'], ['It creates attraction.'], ['Playful replies guarantee an answer.'], ['She is clearly interested in you.'], ['It is more likely to get an answer.'], ['This makes them fall in love with you.'], ['They will fall for you if you send this.'], ['It gets them talking.'],
  ])('refuses the reason: %s', (why) => {
    expect(one('better than i thought', { why })).toBe('claim');
  });
  it('in Spanish and Japanese', () => {
    expect(one('bastante bien, gracias', { request: es(), why: 'Hará que le gustes más.', basis: [{ kind: 'incoming', text: 'examen' }] })).toBe('claim');
    expect(one('思ったよりよかったよ', { request: ja(), why: 'これなら相手はきっと喜びます。', basis: [{ kind: 'incoming', text: '試験' }] })).toBe('claim');
  });
  it('wants both sides of a comparison or none', () => {
    const basis = [{ kind: 'evidence', id: 'e:fast-after-question' }];
    expect(one('better, and yours?', { basis, why: 'They answered within 5 minutes 41 of 60 times after your questions.' })).toBe('claim');
    expect(one('better, and yours?', { basis, why: 'After your questions they answered within 5 minutes 41 of 60 times, after your other messages 50 of 121.' })).toBe('ok');
    expect(one('better, and yours?', { basis, why: 'It asks something back, as your questions do.' })).toBe('ok');
  });
});

describe('style', () => {
  it('refuses what is far outside how the reader writes', () => {
    expect(one('better than i thought, and '.repeat(8))).toBe('style');
    expect(one('phew 😂😂😂😂')).toBe('style');
    const r = full();
    r.style!.emoji = { share: 0, top: [] };
    r.style!.laugh = { share: 0, top: null };
    r.style!.ending = { none: 1, period: 0, question: 0, exclamation: 0, other: 0 };
    expect(one('phew 😂', { request: r })).toBe('style');
    expect(one('phew haha', { request: r })).toBe('style');
    expect(one('phew!!', { request: r })).toBe('style');
    r.style!.messages = 40; // too few to be sure
    expect(one('phew 😂', { request: r })).toBe('ok');
  });
  it('without a style only refuses the extreme', () => {
    expect(one('that was long. '.repeat(20), { request: bare() })).toBe('style');
    expect(one('phew 😂', { request: bare() })).toBe('ok');
  });
});

describe('duplicate', () => {
  it('refuses an option that repeats an earlier one, or a draft already seen', () => {
    const r = checkReplies({ v: 1, lang: 'en', stop: 'none', options: ['better than i thought', 'Better than I thought!', 'honestly fine'].map((text) => ({ text, why: 'It answers.', basis: [inc] })) }, full());
    expect(r.rejected).toEqual([{ index: 1, reason: 'duplicate' }]);
    expect(one('It went OK, i think')).toBe('duplicate');
  });
  it('likeness runs from 0 to 1', () => {
    expect([likeness('a b', 'a b'), likeness('hello there', '全然違う'), likeness('', ''), likeness('', 'a')]).toEqual([1, 0, 1, 0]);
  });
});

describe('hostile input', () => {
  it('never throws and never keeps anything', () => {
    const angry = new Proxy({}, { get() { throw new Error('no'); } });
    const getter = { v: 1, lang: 'en', stop: 'none', get options() { throw new Error('no'); } };
    for (const v of [angry, getter, { v: 1, lang: 'en', stop: 'none', options: [angry] }, { v: 1, lang: 'en', stop: 'none', options: new Array(1e6) }]) expect(checkReplies(v, full()).options).toEqual([]);
    expect(checkReplies(answer(), null as unknown as ReplyRequest).options).toEqual([]);
    expect(checkReplies(answer(), {} as ReplyRequest).options).toEqual([]);
  });
  it('stays fast', () => {
    for (const text of ['a'.repeat(400), 'i '.repeat(200), '('.repeat(400), '1,'.repeat(200), 'あ'.repeat(400), 'im at '.repeat(66), '「'.repeat(400)]) {
      const t = performance.now();
      one(text, { why: text.slice(0, 300) });
      expect(performance.now() - t).toBeLessThan(1000);
    }
  });
});
