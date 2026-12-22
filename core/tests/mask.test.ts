import { describe, expect, it } from 'vitest';
import { MASK_PATTERN, MASK_TOKENS, maskPrivate } from '../src/mask';
import { rand } from './helpers/gen';

describe('maskPrivate: e-mail addresses', () => {
  it.each([
    ['write to maya.ortiz+uni@example.com ok', 'write to [email] ok'],
    ['MAYA@EXAMPLE.CO.UK', '[email]'],
    ['mi correo: leo_b@correo.mx.', 'mi correo: [email].'],
    ['メールは haru＠example.jp です', 'メールは [email] です'],
    ['a@b.c and d@e.fg', '[email] and [email]'],
  ])('%s', (input, expected) => expect(maskPrivate(input)).toBe(expected));
  it.each([
    // Japanese is written without spaces: the address is found inside the sentence, and the
    // sentence around it stays.
    ['メールはleo@example.jpです', 'メールは[email]です'],
    ['連絡はharu＠example.co.jpまで', '連絡は[email]まで'],
    ['leo (at) example.org', '[email]'],
    ['leo[at]example.org', '[email]'],
    ['mailto:leo@example.org', 'mailto:[email]'],
  ])('%s', (input, expected) => expect(maskPrivate(input)).toBe(expected));
  it('leaves an @ that is not an address', () => {
    expect(maskPrivate('see you @ 5, @maya said so')).toBe('see you @ 5, @maya said so');
  });
});

describe('maskPrivate: links', () => {
  it.each([
    ['look https://example.com/a?b=c#d now', 'look [link] now'],
    ['http://EXAMPLE.com.', '[link].'],
    ['www.example.org/path, ok?', '[link], ok?'],
    ['es instagram.com/leo.brandt!', 'es [link]!'],
    ['mira (https://maps.example.com/x)', 'mira ([link])'],
    ['これ見て https://example.jp/あ。', 'これ見て [link]。'],
    ['open youtu.be/abc123 later', 'open [link] later'],
  ])('%s', (input, expected) => expect(maskPrivate(input)).toBe(expected));
  it.each([
    // No scheme, inside Japanese text with no spaces.
    ['ここ見てexample.jp/abcね', 'ここ見て[link]ね'],
    ['サイトはexample.co.jpです', 'サイトは[link]です'],
    ['line.me/ti/p/AbC1でつながろう', '[link]でつながろう'],
    // Any host with a path is a link, whatever its ending; no part of the path is left behind.
    ['maps.app.goo.gl/AbCdEf123', '[link]'],
    ['photos.example/lake', '[link]'],
    ['see foo.xyz/secret?x=1 ok', 'see [link] ok'],
    ['foo.shop/x and foo.to/y', '[link] and [link]'],
    // More endings that are links on their own.
    ['my site is foo.ai', 'my site is [link]'],
    ['foo.eu, foo.ru, foo.ch, foo.nl', '[link], [link], [link], [link]'],
  ])('%s', (input, expected) => expect(maskPrivate(input)).toBe(expected));
  it.each(['see you tmrw.ok', 'no.way', 'version 2.0 is out', 'e.g. this', 'a...b', 'i.e.me too'])('leaves "%s"', (input) => {
    expect(maskPrivate(input)).toBe(input);
  });
});

describe('maskPrivate: phone numbers', () => {
  it.each([
    ['call +34 612 345 678 ok', 'call [phone] ok'],
    ['mi número es 612345678', 'mi número es [phone]'],
    ['(555) 123-4567', '[phone]'],
    ['+1-555-123-4567.', '[phone].'],
    ['電話は 090-1234-5678 です', '電話は [phone] です'],
    ['０９０－１２３４－５６７８', '[phone]'],
    ['t.co/abc and bit.ly/xyz', '[link] and [link]'],
    ['555 1234 567 and 555 7654 321', '[phone] and [phone]'],
    ['order 1 000 000 units', 'order [phone] units'],
  ])('%s', (input, expected) => expect(maskPrivate(input)).toBe(expected));
  it.each([
    // Glued to Japanese text, half and full width.
    ['電話は09012345678です', '電話は[phone]です'],
    ['番号は０９０１２３４５６７８だよ', '番号は[phone]だよ'],
    ['携帯090-1234-5678にかけて', '携帯[phone]にかけて'],
    // Longer than any phone number: a card or an account number is no less private.
    ['card 4111 1111 1111 1111', 'card [phone]'],
    ['IBAN ES91 2100 0418 4502 0005 1332', 'IBAN ES91 [phone]'],
    ['1234 5678 9012 3456 7890', '[phone]'],
  ])('%s', (input, expected) => expect(maskPrivate(input)).toBe(expected));
  it.each([
    'on 2025-05-24 we met', 'el 24/05/2025', '24.05.25 was fun', 'lost 400 on the match', 'at 23:15', 'room 101, 3rd floor',
    '11,739 messages', '123456', 'abc1234567', '2025年5月24日 10:30',
  ])('leaves "%s"', (input) => expect(maskPrivate(input)).toBe(input));
});

describe('maskPrivate: properties', () => {
  const PIECES = ['hey', 'call me', '+34 612 345 678', 'a@b.com', 'https://x.io/y', 'www.z.net', '2025-01-02', '12:30', 'ok.', '（', '）', '電話', '０９０', '-', '1234', '5678', ' ', '\n', '@', '.com', '😀'];
  it('masking twice is the same as masking once', () => {
    for (let seed = 0; seed < 300; seed++) {
      const r = rand(seed);
      const text = Array.from({ length: 1 + r.below(12) }, () => r.pick(PIECES)).join(r.pick(['', ' ']));
      const once = maskPrivate(text);
      expect(maskPrivate(once), `seed ${seed}: ${JSON.stringify(text)}`).toBe(once);
    }
  });
  it('never leaves an address, a scheme or a long digit run behind', () => {
    for (let seed = 0; seed < 300; seed++) {
      const r = rand(seed);
      const text = Array.from({ length: 1 + r.below(12) }, () => r.pick(PIECES)).join(' ');
      const masked = maskPrivate(text);
      expect(masked, `seed ${seed}`).not.toMatch(/[a-z0-9]@[a-z0-9]+\.[a-z]/i);
      expect(masked, `seed ${seed}`).not.toMatch(/https?:\/\//);
      expect(masked, `seed ${seed}`).not.toMatch(/\d{7,}/);
    }
  });
  it('does not throw on odd input and returns plain text unchanged', () => {
    for (const text of ['', ' ', '\u0000', '+', '((((((((', '+'.repeat(5000), '1'.repeat(5000), '@'.repeat(5000), 'a.'.repeat(5000), '\ud800']) {
      expect(() => maskPrivate(text)).not.toThrow();
    }
    expect(maskPrivate('just a normal message, nothing here')).toBe('just a normal message, nothing here');
  });
});

describe('mask tokens', () => {
  it('MASK_PATTERN finds exactly the three marks', () => {
    const masked = maskPrivate('a@b.com, https://x.io and +34 612 345 678 [not a mask]');
    expect(masked.match(MASK_PATTERN)).toEqual(['[email]', '[link]', '[phone]']);
    expect([...MASK_TOKENS].sort()).toEqual(['[email]', '[link]', '[phone]']);
  });
});
