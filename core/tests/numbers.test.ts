import { describe, expect, it } from 'vitest';
import { extractNumbers, kanjiValue } from '../src/numbers';

/** The first reading of each number found. */
const first = (text: string, lang = 'en'): number[] => extractNumbers(text, lang).numbers.map((f) => (f.alts[0] as { n: number }[]).map((x) => x.n)).flat();
/** Every reading of the only number found. */
const readings = (text: string, lang = 'en'): number[][] => {
  const { numbers } = extractNumbers(text, lang);
  expect(numbers).toHaveLength(1);
  return (numbers[0] as (typeof numbers)[number]).alts.map((a) => a.map((x) => x.n));
};

describe('extractNumbers: digits', () => {
  it.each([
    ['63 times', [63]],
    ['you sent 11739 messages over 411 days', [11739, 411]],
    ['a median of 5.2 minutes', [5.2]],
    ['59% of the texts', [59]],
    ['58.8 % de los mensajes', [58.8]],
    ['０１２ and ６３回', [12, 63]],
    ['room 007', [7]],
    ['the 1st, the 2nd and the 3rd', [1, 2, 3]],
    ['m9424 said so', [9424]],
    ['between 5 and 10', [5, 10]],
    ['no numbers here', []],
  ])('%s', (text, expected) => expect(first(text)).toEqual(expected));
});

describe('extractNumbers: thousands separators and decimal marks', () => {
  it('reads 11,739 as a whole number; in Spanish also as a decimal with a comma', () => {
    expect(readings('11,739 messages')).toEqual([[11739]]);
    expect(readings('11,739 mensajes', 'es')).toEqual([[11739], [11.739]]);
  });
  it('reads 11.739 as a whole number (Spanish) or a decimal (English)', () => {
    expect(readings('11.739 mensajes', 'es')).toEqual([[11739], [11.739]]);
  });
  it('reads 11 739 (space, no-break space, narrow no-break space) as one number or two', () => {
    for (const sp of [' ', '\u00a0', '\u202f']) expect(readings(`11${sp}739 messages`)).toEqual([[11739], [11, 739]]);
  });
  it("reads 11'739 as one number", () => {
    expect(readings("11'739")).toEqual([[11739]]);
    expect(readings('11’739')).toEqual([[11739]]);
  });
  it.each([
    ['1,234,567', [[1234567]]],
    ['1.234.567', [[1234567]]],
    ['1,234,567.5', [[1234567.5]]],
    ['1.234.567,5', [[1234567.5]]],
    ['10,5', [[10.5]]],
    ['10.5', [[10.5]]],
    ['1 234 567', [[1234567], [1, 234, 567]]],
  ])('%s', (text, expected) => expect(readings(text)).toEqual(expected));
  it('does not join a year to a day', () => {
    expect(first('on May 24 2025 you wrote')).toEqual([24, 2025]);
  });
});

describe('extractNumbers: compact forms', () => {
  it.each([
    ['11.7k messages', 11700, 1000],
    ['11.7K', 11700, 1000],
    ['12 mil mensajes', 12000, 1000],
    ['1.2万件', 12000, 10000],
    ['3千回', 3000, 1000],
    ['2 million', 2e6, 1e6],
    ['2 millones', 2e6, 1e6],
  ])('%s', (text, n, unit) => {
    const { numbers } = extractNumbers(text);
    expect(numbers[0]?.alts[0]).toEqual([{ n, unit }]);
  });
  it('reads 1万1739 exactly', () => {
    expect(readings('1万1739件')).toEqual([[11739]]);
  });
  it('keeps both readings of a bare m', () => {
    expect(readings('5 m')).toEqual([[5e6], [5]]);
  });
  it('does not take the k of a word', () => {
    expect(readings('5 kisses')).toEqual([[5]]);
  });
});

describe('extractNumbers: dates and times', () => {
  it.each([
    ['on 2025-05-24', [2025, 5, 24]],
    ['el 24/05/2025', [24, 5, 2025]],
    ['am 24.05.2025', [24, 5, 2025]],
    ['2025年5月24日', [2025, 5, 24]],
    ['at 23:15', [23, 15]],
    ['at 23:15:09', [23, 15, 9]],
    ['at 3am', [3]],
    ['in June 2025', [2025]],
    ["in '25", [25]],
  ])('%s', (text, expected) => expect(first(text)).toEqual(expected));
});

describe('extractNumbers: English words', () => {
  it.each([
    ['sixty-three times', [63]],
    ['sixty three times', [63]],
    ['eleven thousand seven hundred and thirty-nine messages', [11739]],
    ['two hundred and eight days', [208]],
    ['a hundred times', [100]],
    ['a thousand and one nights', [1001]],
    ['nineteen', [19]],
    ['five days, four nights', [5, 4]],
    ['one two three', [2, 3]],
    ['twice as long', [2]],
    ['hundreds of messages', [100]],
    ['dozens of times, a dozen calls', [12, 12]],
    ['zero replies', [0]],
    ['Three Hundred', [300]],
    ['a five-day silence', [5]],
    ['forty-something', [40]],
  ])('%s', (text, expected) => expect(first(text)).toEqual(expected));
  it.each([
    'one of you always starts', 'no one', 'one-sided', 'the two of you', 'you two', 'two of them know', 'someone', 'once upon a time',
    'the double-texting', 'half the time', 'a first step', 'a second chance', 'tension', 'often', 'a lot', 'none',
  ])('finds no number in "%s"', (text) => expect(first(text)).toEqual([]));
});

describe('extractNumbers: Spanish words', () => {
  it.each([
    ['sesenta y tres veces', [63]],
    ['once mil setecientos treinta y nueve mensajes', [11739]],
    ['doscientos ocho días', [208]],
    ['dieciséis', [16]],
    ['veintidós', [22]],
    ['veintiún días', [21]],
    ['cien veces', [100]],
    ['ciento cinco', [105]],
    ['mil gracias', [1000]],
    ['dos mil', [2000]],
    ['un millón', [1e6]],
    ['quinientas veces', [500]],
    ['cientos de mensajes', [100]],
    ['once veces', [11]],
    ['tres o cuatro', [3, 4]],
    ['cero respuestas', [0]],
  ])('%s', (text, expected) => expect(first(text, 'es')).toEqual(expected));
  it.each(['una vez más', 'un mensaje', 'los dos', 'las dos', 'ustedes dos', 'ten cuidado', 'el doble', 'la mitad', 'la media', 'siempre'])(
    'finds no number in "%s"', (text) => expect(first(text, 'es')).toEqual([]),
  );
  it('"once" is eleven only in Spanish, "ten" is ten only outside Spanish', () => {
    expect(first('once', 'en')).toEqual([]);
    expect(first('once', 'es')).toEqual([11]);
    expect(first('ten', 'en')).toEqual([10]);
    expect(first('ten', 'es')).toEqual([]);
  });
});

describe('extractNumbers: Japanese numerals', () => {
  it.each([
    ['六十三回', [63]],
    ['一万千七百三十九件', [11739]],
    ['二百八日', [208]],
    ['二〇二五年', [2025]],
    ['三回も言った', [3]],
    ['五分で返信', [5]],
    ['十回', [10]],
    ['百回', [100]],
    ['数百回', [100]],
    ['何十も', [10]],
    ['二倍', [2]],
    ['三億', [3e8]],
    ['千二百', [1200]],
  ])('%s', (text, expected) => expect(first(text, 'ja')).toEqual(expected));
  it.each(['一緒に', '一番', '一人で', '二人とも', '十分です', '万一', '万が一', '八つ当たり', '九州', '三角関係', '千葉', '二度としない', '第三者', '七夕', 'もう一度'])(
    'finds no number in "%s"', (text) => expect(first(text, 'ja')).toEqual([]),
  );
  it('kanjiValue', () => {
    expect(kanjiValue('十')).toBe(10);
    expect(kanjiValue('二十')).toBe(20);
    expect(kanjiValue('百五')).toBe(105);
    expect(kanjiValue('三千二百十四')).toBe(3214);
    expect(kanjiValue('一億二千万')).toBe(120000000);
    expect(kanjiValue('万')).toBe(10000);
  });
});

describe('extractNumbers: other scripts and odd input', () => {
  it('reads circled and superscript digits through NFKC', () => {
    expect(first('① and x²')).toEqual([1, 2]);
  });
  it('flags digits of scripts it cannot read', () => {
    expect(extractNumbers('٦٣ مرة').foreignDigits).toBe(true);
    expect(extractNumbers('६३ बार').foreignDigits).toBe(true);
    expect(extractNumbers('63 times, ６３回, 六十三').foreignDigits).toBe(false);
  });
  it('never throws', () => {
    for (const text of ['', ' ', '.', ',,,,', '1'.repeat(10000), '1,'.repeat(5000), '1 '.repeat(5000), 'one '.repeat(5000), '一'.repeat(5000), '十'.repeat(5000), '\ud800', '0x1F', '1e9', '-5', '+5', '5-', '..5..']) {
      expect(() => extractNumbers(text)).not.toThrow();
    }
  });
});
