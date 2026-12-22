import { describe, expect, it } from 'vitest';
import { ASK, BET, quote, stat, verdict, withLang } from './helpers/narr';

const total = [stat('totals.messages', 11739)];
const deep = [stat('lexicon.not that deep.B', 63)];
const share = [stat('shares.text.A', 0.588)];

describe('checker: every number in the text needs a claim', () => {
  it('accepts a claimed number however the language writes it', () => {
    for (const text of ['11739 messages.', '11,739 messages.', '11 739 messages.', '11\u202f739 messages.', "11'739 messages.", '１１，７３９件。', '1万1739件。']) {
      expect(verdict(text, total), text).toBeUndefined();
    }
    // A point groups thousands in Spanish only; in an English report 11.739 is under twelve.
    expect(verdict('11.739 mensajes.', total, 'summary', withLang('es'))).toBeUndefined();
    expect(verdict('11.739 messages.', total)).toBe('unclaimed-number');
  });
  it('accepts the compact form the app shows', () => {
    expect(verdict('About 11.7k messages.', total)).toBeUndefined();
    expect(verdict('約1.2万件。', total)).toBeUndefined();
    expect(verdict('About 11.8k messages.', total)).toBe('unclaimed-number');
    expect(verdict('About 12k messages.', total)).toBe('unclaimed-number');
  });
  it.each([
    ['a number with no claim behind it', 'You sent 11,739 messages over 411 days.'],
    ['a claimed number changed by one', 'You sent 11,740 messages.'],
    ['a claimed number rounded', 'You sent about 12,000 messages.'],
    ['arithmetic the model did itself', 'That is 28 messages a day out of 11,739.'],
    ['a ratio', 'They wrote 2x as much; 11,739 in all.'],
    ['a number glued to a word', 'See m9424: 11,739 messages.'],
    ['an ordinal in digits', 'It was the 3rd time; 11,739 messages.'],
    ['a superscript', 'You texted them 11,739 times².'],
    ['a circled digit', '① 11,739 messages.'],
  ])('refuses %s', (_name, text) => {
    expect(verdict(text, total)).toBe('unclaimed-number');
  });
  it('checks numbers in a closing paragraph too, which has no claims to back them', () => {
    expect(verdict('Keep going.', [], 'closing')).toBeUndefined();
    expect(verdict('Text them 3 times a day.', [], 'closing')).toBe('unclaimed-number');
    expect(verdict('Keep going, the two of you.', [], 'closing')).toBeUndefined();
  });
  it('a claim in another paragraph does not back this one', () => {
    expect(verdict('You said it 63 times.', total)).toBe('unclaimed-number');
  });
});

describe('checker: numbers written as words', () => {
  it.each([
    ['en', 'You typed it sixty-three times.', true],
    ['en', 'You typed it sixty-four times.', false],
    ['en', 'You typed it sixty three times.', true],
    ['en', 'You typed it a hundred times.', false],
    ['en', 'You typed it hundreds of times.', false],
    ['en', 'You typed it twice as often as that, 63 in all.', false],
    ['en', 'You typed it dozens of times.', false],
    ['es', 'Lo escribiste sesenta y tres veces.', true],
    ['es', 'Lo escribiste sesenta y cuatro veces.', false],
    ['es', 'Lo escribiste cientos de veces.', false],
    ['es', 'Lo escribiste once veces.', false],
    ['ja', 'あなたは六十三回それを書きました。', true],
    ['ja', 'あなたは六十四回それを書きました。', false],
    ['ja', 'あなたは数十回それを書きました。', false],
    ['ja', 'あなたは６３回それを書きました。', true],
    ['ja', 'あなたは６４回それを書きました。', false],
  ] as const)('%s: %s', (lang, text, accepted) => {
    expect(verdict(text, deep, 'phrases', withLang(lang))).toBe(accepted ? undefined : 'unclaimed-number');
  });
  it.each([
    ['en', 'eleven thousand seven hundred and thirty-nine messages'],
    ['es', 'once mil setecientos treinta y nueve mensajes'],
    ['ja', '一万千七百三十九件のメッセージ'],
  ] as const)('%s: accepts the total spelled out, refuses it one off', (lang, text) => {
    expect(verdict(text, total, 'summary', withLang(lang))).toBeUndefined();
    const off = { en: text.replace('thirty-nine', 'forty'), es: text.replace('treinta y nueve', 'cuarenta'), ja: text.replace('三十九', '四十') }[lang];
    expect(verdict(off, total, 'summary', withLang(lang))).toBe('unclaimed-number');
  });
  it('does not mistake everyday words for numbers', () => {
    expect(verdict('One of you always starts, and no one says sorry first; 63 times it was not that deep.', deep)).toBeUndefined();
    expect(verdict('Una cosa más: lo dijiste 63 veces, y los dos lo saben.', deep, 'phrases', withLang('es'))).toBeUndefined();
    expect(verdict('二人とも一緒にいる時間は十分あります。あなたは63回書きました。', deep, 'phrases', withLang('ja'))).toBeUndefined();
  });
});

describe('checker: percentages and shares', () => {
  it.each(['They wrote 58.8% of the texts.', 'They wrote 59% of the texts.', 'They wrote 59 percent of the texts.', 'Escribió el 58,8 % de los mensajes.', '相手が58.8％を書きました。', '相手が５９パーセントを書きました。'])(
    'accepts "%s"', (text) => expect(verdict(text, share)).toBeUndefined(),
  );
  it.each(['They wrote 60% of the texts.', 'They wrote 58% of the texts.', 'They wrote 5.88% of the texts.', 'They wrote 6割.', 'They wrote 588 of every 1,000.', 'Nearly 2/3 of the texts.', 'They wrote fifty-nine percent... or sixty.'])(
    'refuses "%s"', (text) => expect(verdict(text, share)).toBe('unclaimed-number'),
  );
  it('does not let a count pass as a percentage of itself', () => {
    expect(verdict('You said it 6,300% more.', deep)).toBe('unclaimed-number');
    expect(verdict('You said it 0.63 times.', deep)).toBe('unclaimed-number');
  });
  it('accepts a decimal stat to one decimal', () => {
    const avg = [stat('monthly.2025-01.avg_len.A', 10.5)];
    expect(verdict('Their messages averaged 10.5 characters in January 2025.', avg)).toBeUndefined();
    expect(verdict('Sus mensajes: 10,5 caracteres de media en enero de 2025.', avg, 'summary', withLang('es'))).toBeUndefined();
    expect(verdict('Their messages averaged 11 characters.', avg)).toBe('unclaimed-number');
    expect(verdict('Their messages averaged 10 characters.', avg)).toBe('unclaimed-number');
  });
});

describe('checker: dates and times', () => {
  const record = [stat('totals.record_day.0', '2025-05-24'), stat('totals.record_day.1', 67)];
  it.each([
    'Your record: 67 messages on 24 May 2025.', 'Your record: 67 messages on May 24, 2025.', 'Your record: 67 messages on 2025-05-24.',
    'Tu récord: 67 mensajes el 24/05/2025.', 'Tu récord: 67 mensajes el 24.05.2025.', '記録は2025年5月24日の67件です。',
  ])('accepts a claimed date written as "%s"', (text) => expect(verdict(text, record, 'rhythm')).toBeUndefined());
  it.each(['Your record: 67 messages on 25 May 2025.', 'Your record: 67 messages on 24 May 2024.', 'Your record: 67 messages on 24/06/2025.', '記録は2025年5月23日の67件です。', "67 messages on 24 May '25."])(
    'refuses another date: "%s"', (text) => expect(verdict(text, record, 'rhythm')).toBe('unclaimed-number'),
  );
  it('lets a paragraph name the month or the hour that is in a claimed path', () => {
    expect(verdict('In June 2025 they sent 695 texts.', [stat('monthly.2025-06.count.A', 695)], 'turning-points')).toBeUndefined();
    expect(verdict('In 06/2025 they sent 695 texts.', [stat('monthly.2025-06.count.A', 695)], 'turning-points')).toBeUndefined();
    expect(verdict('In July 2026 they sent 695 texts.', [stat('monthly.2025-06.count.A', 695)], 'turning-points')).toBe('unclaimed-number');
    expect(verdict('At 23:00 they have sent 349 texts over the months.', [stat('hours.A.23', 349)], 'rhythm')).toBeUndefined();
    expect(verdict('At 11 pm they have sent 349 texts over the months.', [stat('hours.A.23', 349)], 'rhythm')).toBeUndefined();
    expect(verdict('At 10 pm they have sent 349 texts over the months.', [stat('hours.A.23', 349)], 'rhythm')).toBe('unclaimed-number');
  });
  it('lets a paragraph write out a claimed silence', () => {
    const silence = [stat('silences.0.days', 5), stat('silences.0.from', '2025-07-31'), stat('silences.0.to', '2025-08-06')];
    expect(verdict('Your longest silence: 5 days, from 31 July to 6 August 2025.', silence, 'rhythm')).toBeUndefined();
    expect(verdict('Your longest silence: 6 days, from 31 July to 6 August 2025.', silence, 'rhythm')).toBeUndefined(); // 6 is also the day (and 7 and 8 the months): see the README
    expect(verdict('Your longest silence: 9 days, from 31 July to 6 August 2025.', silence, 'rhythm')).toBe('unclaimed-number');
  });
  it('lets a paragraph give the date and time of an excerpt it quotes, and the numbers inside the quote', () => {
    const bet = [quote(BET, 'lost 400 on the match lol')];
    expect(verdict('On 22 November 2025 at 14:31 you wrote "lost 400 on the match lol".', bet, 'turning-points')).toBeUndefined();
    expect(verdict('On 22 November 2025, at about 2 pm, you lost 400.', bet, 'turning-points')).toBeUndefined();
    expect(verdict('On 23 November 2025 you wrote "lost 400 on the match lol".', bet, 'turning-points')).toBe('unclaimed-number');
    expect(verdict('You lost 4,000 that day.', bet, 'turning-points')).toBe('unclaimed-number');
    expect(verdict('On 22 November 2025 they asked for the rent.', [quote(ASK, 'send me the rent part')], 'turning-points')).toBeUndefined();
  });
});

describe('checker: digits it cannot read', () => {
  it('refuses a paragraph with digits of another script', () => {
    expect(verdict('You said it ٦٣ times.', deep)).toBe('unclaimed-number');
    expect(verdict('You said it ६३ times.', deep)).toBe('unclaimed-number');
    expect(verdict('You said it ๖๓ times.', deep)).toBe('unclaimed-number');
  });
});
