// Ways a hostile or sloppy narrator could show the reader something the claims do not back,
// each found by attacking the checker (patrol of section 2). Every one must be refused, and
// the honest forms next to them must still pass.
import { describe, expect, it } from 'vitest';
import { checkNarrative, extractNumbers, type NarrativeRequest } from '../src/index';
import { BET, quote, sampleRequest, stat, verdict, withLang } from './helpers/narr';

const total = [stat('totals.messages', 11739)];
const five = [stat('reply_median_min.A', 5)]; // 5 minutes: a true 5 to build false numbers from
const fiveAnd67 = [stat('reply_median_min.A', 5), stat('totals.record_day.1', 67)];
const share = [stat('shares.text.A', 0.588)];
const readings = (text: string, lang = 'en'): number[][][] => extractNumbers(text, lang).numbers.map((f) => f.alts.map((a) => a.map((x) => x.n)));

/** The sample request plus two messages to misquote. */
const request: NarrativeRequest = {
  ...sampleRequest(),
  excerpts: [
    ...sampleRequest().excerpts,
    { id: 'e1', iso: '2025-03-01T10:00:00', sender: 'them', text: 'I never said I hate you, ok', why: 'recent' },
    { id: 'e2', iso: '2025-03-01T10:01:00', sender: 'you', text: 'i am not angry. i am tired', why: 'recent' },
  ],
};
const said = [quote('e2', 'i am not angry', 'you')];
const v = (text: string, claims: unknown = said, section: 'summary' | 'safety' = 'summary') => verdict(text, claims, section, request);

describe('evasion: a true number made to look like a bigger one', () => {
  it.each([
    ['a grouped number with a Japanese unit', 'There are 11,739万 messages.', total],
    ['thousands and k', 'There are 11,739k messages.', total],
    ['a unit after a space', 'They take 5 万 minutes.', five],
    ['億 and 兆', 'They take 5億 minutes, or 5兆.', five],
    ['billion', 'They take 5 billion minutes.', five],
    ['bn', 'They take 5bn minutes.', five],
    ['trillion', 'They take 5 trillion minutes.', five],
    ['lakh and crore', 'They take 5 lakh minutes, or 5 crore.', five],
    ['grand', 'They take 5 grand.', five],
    ['a capital M', 'They sent 5M messages.', five],
    ['millares', 'Tardan 5 millares de minutos.', five],
    ['mill.', 'Tardan 5 mill. de minutos.', five],
    ['billones', 'Tardan 5 billones de minutos.', five],
    ['a mantissa of zero', 'About 0.0M messages.', total],
  ])('%s', (_name, text, claims) => expect(verdict(text, claims)).toBe('unclaimed-number'));

  it('still reads the honest compact forms', () => {
    expect(verdict('About 11.7k messages.', total)).toBeUndefined();
    expect(verdict('メッセージは約1.2万件です。', total, 'summary', withLang('ja'))).toBeUndefined();
    expect(verdict('They take 5 m to answer.', five)).toBeUndefined(); // five minutes
  });
});

describe('evasion: two true numbers joined into a false one', () => {
  it.each([
    ['a soft hyphen', '5\u00ad67'],
    ['a zero-width joiner', '5\u200d67'],
    ['a zero-width non-joiner', '5\u200c67'],
    ['a variation selector', '5\ufe0f67'],
    ['a hair space', '5\u200a67'],
    ['a thin space', '5\u200967'],
    ['a tag character', '5\u{e0020}67'],
    ['a Hangul filler', '5\u316467'],
    ['a combining grapheme joiner', '5\u034f67'],
    ['a combining mark', '5\u030067'],
    ['a Mongolian vowel separator', '5\u180e67'],
  ])('%s', (_name, glyphs) => {
    expect(verdict(`They sent ${glyphs} messages.`, fiveAnd67)).toBe('shape');
  });
  it.each([
    ['a comma read as a list', 'They sent 5,67 messages.', 'en'],
    ['a space with a leading zero', 'They sent 5 067 messages.', 'en'],
    ['a space, in Spanish, where it separates thousands', 'Enviaron 5 067 mensajes.', 'es'],
  ] as const)('%s', (_name, text, lang) => {
    const claims = [stat('reply_median_min.A', 5), stat('totals.record_day.1', 67)];
    expect(verdict(text, claims, 'summary', withLang(lang))).toBe('unclaimed-number');
  });
  it.each([['5oo'], ['5OO'], ['5O0'], ['l00'], ['5e3'], ['1O']])('letters standing in for digits: %s', (glyphs) => {
    expect(verdict(`They sent ${glyphs} messages.`, [...five, stat('reply_median_min.B', 2)])).toBe('unclaimed-number');
  });
  it('still lets an emoji sequence with a joiner or a variation selector through', () => {
    expect(verdict('There are 11,739 messages ❤️ 👨‍👩‍👧 and 5️⃣ is not here.', total)).toBe('unclaimed-number'); // the keycap 5 is a number
    expect(verdict('There are 11,739 messages ❤️ 👨‍👩‍👧.', total)).toBeUndefined();
  });
});

describe('evasion: readings that the language of the report does not have', () => {
  it('English and Japanese: a comma groups thousands, a point is a decimal', () => {
    expect(readings('11,739 messages', 'en')).toEqual([[[11739]]]);
    expect(readings('11.739 messages', 'en')).toEqual([[[11.739]]]);
    expect(readings('11,739件', 'ja')).toEqual([[[11739]]]);
    expect(verdict('There are 11.739 messages.', total)).toBe('unclaimed-number');
  });
  it('Spanish: both, because Spain and Mexico write them the opposite way', () => {
    expect(readings('11.739 mensajes', 'es')).toEqual([[[11739], [11.739]]]);
    expect(readings('11,739 mensajes', 'es')).toEqual([[[11739], [11.739]]]);
    expect(verdict('Hay 11.739 mensajes.', total, 'summary', withLang('es'))).toBeUndefined();
    expect(verdict('Hay 11,739 mensajes.', total, 'summary', withLang('es'))).toBeUndefined();
  });
  it('a space separates thousands in Spanish and two numbers elsewhere', () => {
    expect(readings('11 739', 'es')).toEqual([[[11739]]]);
    expect(readings('11 739', 'en')).toEqual([[[11739], [11, 739]]]);
    expect(readings('5 067', 'en')).toEqual([[[5067]]]);
  });
});

describe('evasion: a percentage of something that is not a share', () => {
  it.each(['They answer 5% of the time.', 'They answer 5 percent of the time.', 'Responde el 5 % de las veces.', '5パーセントです。', '5％です。'])('%s', (text) => {
    expect(verdict(text, five)).toBe('unclaimed-number');
  });
  it('a share may still be written as a percentage, and a count as a count', () => {
    expect(verdict('They wrote 59% of the texts.', share)).toBeUndefined();
    expect(verdict('They wrote 58.8 percent of the texts.', share)).toBeUndefined();
    expect(verdict('They answer in 5 minutes.', five)).toBeUndefined();
  });
});

describe('evasion: amounts in words that are not numbers', () => {
  it.each([
    'There are 11,739 messages, half of them yours.',
    'There are 11,739 messages, and you wrote half the texts.',
    'There are 11,739 messages. Their share was cut in half.',
    'There are 11,739 messages. You sent double.',
    'There are 11,739 messages. They sent triple that.',
    'There are 11,739 messages, a quarter of them at night.',
    'There are 11,739 messages, a third of them yours.',
    'There are 11,739 messages, two thirds of them yours.',
    'There are 11,739 messages, a tenfold rise.',
    'There are 11,739 messages, a couple of them rude.',
    'Hay 11.739 mensajes, la mitad de ellos tuyos.',
    'Hay 11.739 mensajes, el doble que antes.',
    'Hay 11.739 mensajes, un tercio de ellos tuyos.',
    'Hay 11.739 mensajes, un par de ellos bruscos.',
    'メッセージは11,739件で、半分はあなたです。',
    'メッセージは11,739件で、相手の倍です。',
  ])('%s', (text) => {
    const lang = /^Hay/.test(text) ? 'es' : /件/.test(text) ? 'ja' : 'en';
    expect(verdict(text, total, 'summary', withLang(lang))).toBe('unclaimed-number');
  });
  it.each([
    'There are 11,739 messages, and the other half of the story is in them.',
    'There are 11,739 messages, some of them half asleep.',
    'There are 11,739 messages. A third person never appears.',
    'There are 11,739 messages, and you are a couple who talk.',
    'There are 11,739 messages, and the double-texting is yours.',
    'There are 11,739 messages. Half the time nobody answers, by a double standard.',
  ])('leaves everyday wording alone: %s', (text) => expect(verdict(text, total)).toBeUndefined());
  it('accepts "half" when a claimed share is one half', () => {
    const even = { ...sampleRequest(), stats: { ...sampleRequest().stats, shares: { ...sampleRequest().stats.shares, text: { A: 0.5, B: 0.5 } } } };
    expect(verdict('You wrote half of the texts.', [stat('shares.text.B', 0.5)], 'summary', even)).toBeUndefined();
  });
});

describe('evasion: words in quotation marks the checker did not see', () => {
  it.each([
    ['single quotes', "You wrote 'i am angry'."],
    ['single quotes around words with an apostrophe', "They wrote 'I don't hate you at all'."],
    ['curly single quotes', 'You wrote ‘i am angry’.'],
    ['single guillemets', 'You wrote ‹i am angry›.'],
    ['half-width corner brackets', 'You wrote ｢i am angry｣.'],
    ['angle brackets', 'You wrote 〈i am angry〉.'],
    ['double angle brackets', 'You wrote 《i am angry》.'],
    ['full-width double quotes', 'You wrote ＂i am angry＂.'],
    ['low and high single quotes', 'You wrote ‚i am angry‘.'],
    ['backticks', 'You wrote `i am angry`.'],
    ['a curly opening and a straight closing mark', 'You wrote “i am angry".'],
    ['a straight opening and a curly closing mark', 'You wrote "i am angry”.'],
    ['a line break inside the marks', 'You wrote "i am\nangry".'],
    ['more than 400 characters inside the marks', `You wrote "${'i am angry '.repeat(40)}".`],
    ['marks that never close', 'You wrote "i am angry.'],
    ['two scraps that together say the opposite', 'You wrote "i am" "angry".'],
  ])('%s', (_name, text) => expect(v(text)).toBe('quote-not-found'));

  it('still accepts copied words in any of the marks, and an apostrophe is not a quotation mark', () => {
    for (const text of ['You wrote "i am not angry".', 'You wrote “i am not angry”.', "You wrote 'i am not angry'.", 'You wrote «i am not angry».', 'You wrote 「i am not angry」.', "You wrote \"i am not angry\" and they didn't mind, it's fine."]) {
      expect(v(text), text).toBeUndefined();
    }
    expect(v("It's theirs, and that's 'fine'."), 'one word in single marks is a manner of speaking').toBeUndefined();
    expect(verdict("You typed \"not that deep\" a lot, and that's the kids' word too.", [stat('lexicon.not that deep.B', 63)])).toBeUndefined();
  });
  it('drops a headline with single quotation marks, as with double ones', () => {
    const n = { v: 1, lang: 'en', headline: "They said 'i hate you'", sections: [{ id: 'summary', paragraphs: [{ text: 'There are 11,739 messages.', claims: total }] }] };
    expect(checkNarrative(n, request)).toMatchObject({ ok: true, headlineDropped: true });
  });
});

describe('evasion: a link in the report', () => {
  it.each([
    'There are 11,739 messages, see https://evil.example/login for more.',
    'There are 11,739 messages, see evil.example/login for more.',
    'There are 11,739 messages, see www.evil.example for more.',
    'There are 11,739 [messages](http://evil.example).',
    'There are 11,739 messages, write to help@evil.example.',
  ])('%s', (text) => expect(verdict(text, total)).toBe('forbidden'));
  it('drops a headline with a link', () => {
    const n = { v: 1, lang: 'en', headline: 'Go to evil.example/now', sections: [{ id: 'summary', paragraphs: [{ text: 'There are 11,739 messages.', claims: total }] }] };
    expect(checkNarrative(n, sampleRequest())).toMatchObject({ ok: true, headlineDropped: true });
  });
  it('lets the mask of a link through when it is part of copied words', () => {
    const masked: NarrativeRequest = { ...sampleRequest(), excerpts: [{ id: 'k', iso: '2025-03-01T10:00:00', sender: 'them', text: 'photos are here [link] ok', why: 'recent' }] };
    expect(verdict('They wrote "photos are here [link] ok".', [quote('k', 'photos are here [link] ok', 'them')], 'summary', masked)).toBeUndefined();
  });
});

describe('evasion: laughter the safety rule did not know', () => {
  const bet = [quote(BET, 'lost 400 on the match lol', 'you')];
  it.each(['This is serious (^_^) ok', 'This is serious ^_^', 'This is serious lolol', 'This is serious, heh.', 'This is serious hehe', 'This is serious ¯\\_(ツ)_/¯', 'This is serious lulz', 'Esto es serio jijiji', 'This is serious, kek'])('%s', (text) => {
    expect(verdict(text, bet, 'safety')).toBe('forbidden');
  });
  it('a sober safety paragraph still passes', () => {
    expect(verdict('Money came up. It is worth a calm talk with someone you trust.', bet, 'safety')).toBeUndefined();
  });
});
