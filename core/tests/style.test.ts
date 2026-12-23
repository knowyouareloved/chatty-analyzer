import { describe, expect, it } from 'vitest';
import { buildStyleProfile, styleFit, STYLE_MIN_MESSAGES, type Message } from '../src/index';
import { emojiOf, endingOf, isPolite, laughOf, percentile, startsWithCapital, STYLE_MAX_MESSAGES } from '../src/style';
import { sample } from './helpers/sample';

const by = (sender: string, texts: readonly string[]): Message[] => texts.map((text, i) => ({ ts: i * 60_000, iso: new Date(i * 60_000).toISOString().slice(0, 19), sender, text, kind: 'text' as const }));
const times = (n: number, text: string): string[] => new Array<string>(n).fill(text);

describe('the traits of one text', () => {
  it('sees an emoji as a reader does', () => {
    expect(emojiOf('hi 👩‍👩‍👧 ❤️ 👍🏽 🇯🇵')).toEqual(['👩‍👩‍👧', '❤️', '👍🏽', '🇯🇵']);
    expect(emojiOf('© 2024 → 5')).toEqual([]);
  });
  it.each([
    ['ok', 'none'], ['ok 😂', 'none'], ['ok.', 'period'], ['そうだね。', 'period'], ['really?', 'question'], ['¿sí?', 'question'], ['yes!! 🎉', 'exclamation'], ['やった！', 'exclamation'], ['well...', 'other'], ['ね〜', 'other'], ['😂', 'none'], ['うん笑', 'none'],
  ] as const)('%s ends with %s', (text, ending) => {
    expect(endingOf(text)).toBe(ending);
  });
  it.each([
    ['hahaha', 'haha'], ['ahahah', 'haha'], ['jajaj no', 'jaja'], ['lool', 'lol'], ['LMAO', 'lmao'], ['まじか笑', '笑'], ['やばいw', 'w'], ['wwww', 'w'], ['それは草', '草'],
    ['笑顔がいい', null], ['harass', null], ['aloha', null], ['www.example', null], ['草むしり', null], ['new', null], ['XDocument', null],
  ])('%s laughs as %s', (text, form) => {
    expect(laughOf(text)).toBe(form);
  });
  it('tells capitals and politeness only where they exist', () => {
    expect([startsWithCapital('Hi'), startsWithCapital('hi'), startsWithCapital('¿Qué?'), startsWithCapital('こん'), startsWithCapital('5 min')]).toEqual([true, false, true, null, null]);
    expect([isPolite('行きます'), isPolite('行くよ'), isPolite('そうですね。'), isPolite('大丈夫ですか？'), isPolite('ますく買った'), isPolite('hi')]).toEqual([true, false, true, true, false, null]);
  });
  it('percentile is the nearest rank', () => {
    expect([percentile([1, 2, 3, 4], 0.5), percentile([1, 2, 3], 0.5), percentile([7], 0.9), percentile([], 0.5)]).toEqual([2, 2, 7, 0]);
  });
});

describe('buildStyleProfile', () => {
  it('counts only the text messages of that person', () => {
    const messages: Message[] = [...by('Me', ['Hi there.', 'ok 😂', 'really?']), ...by('Them', ['HELLO!!!']), { ...by('Me', ['image omitted'])[0]!, kind: 'media' }];
    const p = buildStyleProfile(messages, 'Me');
    expect(p).toMatchObject({ v: 1, messages: 3, enough: false, emoji: { share: 0.333, top: ['😂'] }, capitals: 0.333, laugh: { share: 0, top: null }, formality: null });
    expect(p.ending).toEqual({ none: 0.333, period: 0.333, question: 0.333, exclamation: 0, other: 0 });
    expect(p.length).toEqual({ low: 4, median: 7, high: 9 });
  });
  it('is honest about nothing at all', () => {
    const p = buildStyleProfile([], 'Me');
    expect(p).toMatchObject({ messages: 0, enough: false, capitals: null, openers: [], phrases: [], langs: { en: 0, es: 0, ja: 0 } });
    expect(JSON.stringify(p)).not.toMatch(/NaN|null,null/);
  });
  it('says there is enough from the thirtieth message on', () => {
    expect(buildStyleProfile(by('Me', times(STYLE_MIN_MESSAGES - 1, 'ok')), 'Me').enough).toBe(false);
    expect(buildStyleProfile(by('Me', times(STYLE_MIN_MESSAGES, 'ok')), 'Me').enough).toBe(true);
  });
  it('reads the latest messages of a very long chat', () => {
    const p = buildStyleProfile(by('Me', [...times(STYLE_MAX_MESSAGES, 'Old way.'), ...times(STYLE_MAX_MESSAGES, 'new way')]), 'Me');
    expect(p.messages).toBe(STYLE_MAX_MESSAGES);
    expect(p.capitals).toBe(0);
  });
  it('finds openers and phrases, whole and once', () => {
    const p = buildStyleProfile(by('Me', ['wait what is that', 'wait im coming', 'wait no way', 'wait who said it', 'on my way', 'on my way home', 'im on my way', 'on my way now', ...times(10, 'fine')]), 'Me');
    expect(p.openers).toEqual(['wait']);
    expect(p.phrases).toContain('on my way');
    expect(p.phrases).not.toContain('my way');
  });
  it('finds repeated short messages in Japanese, and how polite they are', () => {
    const p = buildStyleProfile(by('Me', [...times(4, 'おつかれさま！'), ...times(3, '今から帰る笑'), '明日行きます', '映画どうだった？']), 'Me');
    expect(p.phrases).toEqual(expect.arrayContaining(['おつかれさま', '今から帰る']));
    expect(p).toMatchObject({ langs: { en: 0, es: 0, ja: 1 }, formality: 0.111, capitals: null });
  });
  it('keeps names, private details and safety topics out of the phrases', () => {
    const p = buildStyleProfile([...by('Me', [...times(9, 'call Maya now'), ...times(9, 'ask Sofia first'), ...times(9, 'im so drunk again'), ...times(9, 'write to me@example.com ok'), ...times(9, 'さくらちゃん待って'), ...times(9, 'see u soon')]), ...by('Maya Ortiz', ['hi']), ...by('さくら', ['hi'])], 'Me');
    expect(p.phrases).toContain('see u soon');
    expect(JSON.stringify(p)).not.toMatch(/maya|sofia|drunk|example|さくら/i);
  });
  it('knows a name in its other forms, and names in kana, which no dictionary has', () => {
    const say = (...lines: string[]) => lines.flatMap((line) => times(9, line));
    const p = buildStyleProfile([...by('Leonardo Brandt', say('mayita ven ya', 'oye mayaaa espera', 'soy leo otra vez', 'Dr. Robles dice hola', 'pues nada nuevo')), ...by('Maya Ortíz', ['hi'])], 'Leonardo Brandt');
    expect(p.phrases.join(' ')).toMatch(/pues nada nuevo/);
    expect(JSON.stringify([p.phrases, p.openers])).not.toMatch(/maya|mayi|leo|robles/i);
    const j = buildStyleProfile([...by('ひろ', say('まや、おはよう', 'マヤ起きてる', '山田さん元気', 'ひろだよ', 'たくさん食べた', 'ちゃんと寝てね')), ...by('まや', ['hi'])], 'ひろ');
    expect(j.phrases.sort()).toEqual(['たくさん食べた', 'ちゃんと寝てね']);
  });
  it('describes the two people of the sample chat', () => {
    const { messages } = sample();
    const leo = buildStyleProfile(messages, 'Leo Brandt');
    const maya = buildStyleProfile(messages, 'Maya Ortiz');
    expect(leo.length.median).toBeLessThan(maya.length.median);
    expect(maya.emoji.share).toBeGreaterThan(leo.emoji.share);
    for (const p of [leo, maya]) expect(Object.values(p.ending).reduce((a, b) => a + b)).toBeCloseTo(1, 2);
  });
});

describe('styleFit', () => {
  const low = buildStyleProfile(by('Me', [...times(40, 'ok see u later'), ...times(10, 'lol no'), ...times(5, 'where r u?')]), 'Me');
  it('prefers what the person would write', () => {
    expect(styleFit('ok see u there', low)).toBeGreaterThan(styleFit('That sounds wonderful! I cannot wait to see you there. ✨', low));
    expect(styleFit('lol ok', low)).toBeGreaterThan(styleFit('jajaja ok', low));
  });
  it('is a finite number for anything', () => {
    for (const t of ['', '😂', 'a'.repeat(10_000), '\ud800', '。']) for (const p of [low, buildStyleProfile([], 'Me')]) expect(Number.isFinite(styleFit(t, p))).toBe(true);
  });
});
