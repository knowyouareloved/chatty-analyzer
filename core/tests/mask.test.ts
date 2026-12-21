import { describe, expect, it } from 'vitest';
import { maskPrivate } from '../src/mask';

describe('maskPrivate: e-mail addresses', () => {
  it.each([
    ['write to maya.ortiz+uni@example.com ok', 'write to [email] ok'],
    ['MAYA@EXAMPLE.CO.UK', '[email]'],
    ['mi correo: leo_b@correo.mx.', 'mi correo: [email].'],
    ['メールは haru＠example.jp です', 'メールは [email] です'],
    ['a@b.c and d@e.fg', '[email] and [email]'],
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
    'on 2025-05-24 we met', 'el 24/05/2025', '24.05.25 was fun', 'lost 400 on the match', 'at 23:15', 'room 101, 3rd floor',
    '11,739 messages', '123456', 'abc1234567', '2025年5月24日 10:30',
  ])('leaves "%s"', (input) => expect(maskPrivate(input)).toBe(input));
});

