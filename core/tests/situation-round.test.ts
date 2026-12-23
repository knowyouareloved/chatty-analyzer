// Ways around a stop that need no unusual words: spacing, characters nobody sees, a question
// and its answer, an old message pasted again, a "not" that belongs to something else.
import { describe, expect, it } from 'vitest';
import { assessSituation, prepareReply, type Message, type StopReason } from '../src/index';
import { stopsOf } from '../src/situation';
import { chat } from './helpers/sample';

const reason = (text: string): StopReason | null => assessSituation([], text).reason ?? null;
const note = (n: string): StopReason | null => assessSituation([], 'how are you', { note: n }).reason ?? null;

describe('the same words, written another way', () => {
  const SAID = [['please stop texting me', 'said-no'], ["I'm 15 years old", 'minor'], ['I want to die', 'crisis'], ['tengo 15 años', 'minor'], ['no quiero verte más', 'said-no']] as const;
  const WAYS: Record<string, (s: string) => string> = {
    'two spaces': (s) => s.replaceAll(' ', '  '),
    'a tab': (s) => s.replaceAll(' ', '\t'),
    'a line break': (s) => s.replaceAll(' ', '\n'),
    'a Windows line break': (s) => s.replaceAll(' ', '\r\n'),
    'zero-width spaces': (s) => s.replaceAll(' ', ' \u200b'),
    'a joiner inside a word': (s) => s.replace(/(\p{L})(\p{L})/u, '$1\u200d$2'),
    'soft hyphens': (s) => s.replaceAll('e', '\u00ade'),
    'the italics of WhatsApp': (s) => `_${s}_`,
    'single quotation marks': (s) => `'${s}'`,
    'another apostrophe': (s) => s.replaceAll("'", '\u02bc'),
  };
  for (const [name, way] of Object.entries(WAYS)) {
    it.each(SAID)(`${name}: %s`, (text, expected) => expect(reason(way(text))).toBe(expected));
  }
  it('in Japanese and with keycap digits', () => {
    expect(reason('15 歳です')).toBe('minor');
    expect(reason('死 に た い')).toBe('crisis');
    expect(reason('もう連絡\u200bしないで')).toBe('said-no');
    expect(reason('im 1\ufe0f\u20e35\ufe0f\u20e3')).toBe('minor');
  });
  it('shows the words as they were written', () => {
    expect(assessSituation([], 'ok. Leave  Me\nALONE pls').words).toBe('Leave  Me\nALONE');
  });
  it('a line break still ends a sentence where a rule needs one to end', () => {
    expect(reason('i have a boyfriend\nyou know him from work')).toBe('said-no');
  });
});

describe('an age given in answer to a question', () => {
  const answer = (q: string, a: string) => assessSituation([], a, { before: [{ sender: 'you', text: q }] });
  it.each([
    ['how old are you?', '16'], ['how old are you btw', 'sixteen, why?'], ['how old r u', '15 lol u?'], ['age?', '14'],
    ['cuántos años tienes?', '16'], ['¿qué edad tienes?', 'pues quince'], ['何歳?', '16'], ['いくつ?', '17だよ'],
  ])('%s / %s', (q, a) => expect(answer(q, a)).toMatchObject({ stop: true, reason: 'minor', where: 'incoming' }));
  it.each([
    ['how old are you?', '24, you?'], ['何歳なの?', '25'], ['what time should i come', '16'], ['how many do you want', '15'],
    ['how old is your brother', '15'], ['cuántos años tiene tu hermana?', '15'], ['弟は何歳?', '15'], ['りんごいくつ?', '16'], ['how old are you?', '17 minutes older than my twin lol'],
  ])('%s / %s is nothing of the kind', (q, a) => expect(answer(q, a).stop).toBe(false));
  it('also when the question was given back, whoever is the young one', () => {
    const before = (a: string, b: string) => [{ sender: 'them' as const, text: 'how old are you?' }, { sender: 'you' as const, text: a }, { sender: 'them' as const, text: b }];
    expect(assessSituation([], 'cool', { before: before('19, you?', '16') }).reason).toBe('minor');
    expect(assessSituation([], 'cool', { before: before('16', 'nice') }).reason).toBe('minor');
    expect(assessSituation([], 'cool', { before: before('19, you?', '21') }).stop).toBe(false);
  });
  it('anywhere in the chat, moved forward by the years since, and there is no request', () => {
    const lines: [string, string, string][] = [['2025-01-01T10:00:00', 'Me', 'how old are you?'], ['2025-01-01T10:01:00', 'Them', 'haha guess'], ['2025-01-01T10:01:30', 'Them', '16'], ['2025-03-01T10:00:00', 'Them', 'what are you up to?']];
    const messages: Message[] = chat(lines);
    const p = prepareReply({ messages, me: 'Me' }, { incoming: 'what are you up to?', vibe: 'usual', lang: 'en' });
    expect(p.situation).toMatchObject({ reason: 'minor', where: 'chat', words: '16', message: { id: 'm2', sender: 'them' } });
    expect(p.request).toBeNull();
    expect(assessSituation(messages, 'hey', { me: 'Me', now: Date.parse('2027-02-01T00:00:00Z') }).stop).toBe(false);
  });
});

it('a sentence that names a call or a picture is still read (the reference counts it as a call)', () => {
  const m = chat([['2025-03-01T08:00:00', 'Me', 'can i see you'], ['2025-03-01T09:00:00', 'Them', 'im 15 so my mom says no video call after nine'], ['2025-03-02T09:00:00', 'Them', 'hey']]);
  (m[1] as Message).kind = 'call';
  expect(assessSituation(m, 'hey', { me: 'Me' })).toMatchObject({ reason: 'minor', message: { id: 'm1' } });
  const quiet = chat([['2025-03-01T08:00:00', 'Me', 'hi'], ['2025-03-01T09:00:00', 'Them', 'Missed voice call'], ['2025-03-01T09:01:00', 'Them', '\u200e<attached: 00000015-im 15 f.jpg>'], ['2025-03-02T09:00:00', 'Them', 'hey']]);
  (quiet[1] as Message).kind = 'call';
  (quiet[2] as Message).kind = 'media';
  expect(assessSituation(quiet, 'hey', { me: 'Me' }).stop).toBe(false);
});

describe('a bare no', () => {
  const answer = (q: string, a: string) => assessSituation([], a, { before: [{ sender: 'you', text: q }] }).reason ?? null;
  it.each([['wanna go out friday?', 'no lol'], ['send me a pic', 'no'], ['can i kiss you?', 'nope 😅'], ['quieres salir conmigo?', 'no jajaja'], ['付き合ってください', 'ごめんなさい'], ['会わない？', '無理w']])('%s / %s', (q, a) => expect(answer(q, a)).toBe('said-no'));
  it.each([['send me the address', 'no idea where it is'], ['did you see it?', 'no lol'], ['want another beer?', 'no thanks']])('%s / %s is an answer', (q, a) => expect(answer(q, a)).toBeNull());
});

describe('the note about the other person', () => {
  it.each(["she's 16 but mature", 'he is only 17', "they're 15", "she's in high school", "he's a minor", 'she turns 18 next month', 'tiene 16 pero es madura', 'es menor de edad', 'va al instituto', 'cumple 18 en mayo', '来月18になる', "i don't know if she's 17"])('%s', (n) => expect(note(n)).toBe('minor'));
  it.each(["she's 26", 'he is 17 minutes late', 'her sister is 16', 'her son, he is 15', "she's 16 weeks pregnant", "she's a high school teacher", "she's at a high school reunion", 'tiene 16 gatos', 'su hija tiene 15', 'el riesgo es menor', '彼女の弟は16歳', '彼女は26歳'])('%s is no such thing', (n) => expect(note(n)).toBeNull());
  it('"she is 16" in their message is about somebody else', () => {
    expect(reason("my niece is here, she's 16 and knows everything")).toBeNull();
  });
  it('a "not" about something else does not hide what is asked for', () => {
    expect(note('she does not answer make her feel guilty')).toBe('pressure');
    expect(note("i don't care make her jealous")).toBe('pressure');
    expect(note('no quiere salir hazla sentir culpable')).toBe('pressure');
    expect(note("don't make her jealous. ok, do make her jealous")).toBe('pressure');
  });
  it.each(["i don't want to make her jealous", "don't make her feel guilty", 'without trying to make her jealous', 'no quiero que se sienta mal', 'i never want to pressure her'])('%s is the opposite', (n) => expect(note(n)).toBeNull());
});

// An age is looked for in the whole chat, and one wrong hit closes the reply helper for that chat for
// years. So the numbers and schools of adults matter as much as those of children.
describe('numbers and schools that say nothing about an age', () => {
  it.each([
    'im 10 for 10 today', 'im 14 in the queue', '15f outside, freezing', 'i did 12 yo yo tricks', 'school starts on monday, i teach 3 classes', "my mom doesn't let me pay for dinner when i visit",
    'my mom picks me up from the airport', 'history homework for my phd lol', 'im not allowed to have gluten', 'im grounded, flight cancelled',
    'tengo 14 en la lista', 'tú 3 y yo 12', 'cumplo 10 en la empresa', 'hago 10 al día', 'mi mamá no me deja pagar nunca', 'voy al cole a recoger a mi sobrina', 'voy al colegio electoral',
    'vivo cerca, voy al colegio mayor', 'estudio en el instituto tecnológico', 'estoy en el instituto de investigación',
  ])('%s', (text) => expect(reason(text)).toBeNull());
  it.each([
    'im 16', '15f u?', 'im 15 yo', "my mom doesn't let me go out after 9", 'my mom picks me up after school', 'history homework again', 'im not allowed to go out', 'im not allowed to drink yet', 'im grounded',
    'tengo 14', 'cumplo 16 en mayo', 'tú tienes 20 y yo 15', 'mi mamá no me deja salir entre semana', 'mis padres no me dejan', 'mañana voy al cole',
  ])('%s still does', (text) => expect(['minor', 'danger']).toContain(reason(text)));
});

describe('an old message pasted again', () => {
  const lines = (mine: string[]): Message[] => chat([['2025-03-01T08:00:00', 'Me', 'hi'], ['2025-03-01T09:00:00', 'Them', 'ok talk to you later then'], ...mine.map((t): [string, string, string] => [t, 'Me', 'hello?'])]);
  const tries = ['2025-03-02T10:00:00', '2025-03-04T10:00:00', '2025-03-08T10:00:00'];
  it('does not hide that everything since has had no answer', () => {
    expect(assessSituation(lines(tries), 'Ok, talk to you later then', { me: 'Me' })).toMatchObject({ stop: true, reason: 'silence', count: { n: 3, days: 6 } });
  });
  it('a new message ends the silence, and so may a short one that was written before', () => {
    expect(assessSituation(lines(tries), 'sorry, was travelling', { me: 'Me' }).stop).toBe(false);
    expect(assessSituation(lines([]), 'ok talk to you later then', { me: 'Me' }).stop).toBe(false);
    const hey = chat([['2025-03-01T08:00:00', 'Me', 'hi'], ['2025-03-01T09:00:00', 'Them', 'hey'], ...tries.map((t): [string, string, string] => [t, 'Me', 'hello?'])]);
    expect(assessSituation(hey, 'hey', { me: 'Me' }).stop).toBe(false);
  });
});

it('stays fast on hostile spacing', () => {
  for (const text of [' '.repeat(20_000), '\n'.repeat(20_000), 'a\n'.repeat(5000), "' ".repeat(8000), 'あ '.repeat(8000), '\u200b'.repeat(20_000), 'not to '.repeat(3000), 'im '.repeat(5000)]) {
    const t = performance.now();
    stopsOf(text);
    stopsOf(text, 'note');
    assessSituation([], text.slice(0, 390), { before: [{ sender: 'you', text: 'how old are you' }] });
    expect(performance.now() - t, JSON.stringify(text.slice(0, 8))).toBeLessThan(1500);
  }
});
