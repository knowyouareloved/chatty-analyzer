import { describe, expect, it } from 'vitest';
import { parseLineTime } from '../src/line';

// NOTE: the LINE export format was implemented from published descriptions (LINE's help
// pages and the open-source parsers line-chat-parser and linelog2py). These tests use
// synthetic text written to those descriptions; nothing here has been checked against a real
// export from the owner's phone yet. Variants covered are listed at the top of src/line.ts.

describe('LINE: time fields', () => {
  it('reads 24-hour times', () => {
    expect(parseLineTime('20:52')).toEqual({ hour: 20, minute: 52 });
    expect(parseLineTime('0:05')).toEqual({ hour: 0, minute: 5 });
    expect(parseLineTime('09:00')).toEqual({ hour: 9, minute: 0 });
  });
  it('reads English 12-hour times, before or after, any case, with or without space', () => {
    expect(parseLineTime('8:52 PM')).toEqual({ hour: 20, minute: 52 });
    expect(parseLineTime('8:52PM')).toEqual({ hour: 20, minute: 52 });
    expect(parseLineTime('12:05 am')).toEqual({ hour: 0, minute: 5 });
    expect(parseLineTime('12:05 p.m.')).toEqual({ hour: 12, minute: 5 });
    expect(parseLineTime('PM 8:52')).toEqual({ hour: 20, minute: 52 });
    expect(parseLineTime('8:52\u202fPM')).toEqual({ hour: 20, minute: 52 });
  });
  it('reads Japanese 午前 / 午後 times', () => {
    expect(parseLineTime('午後8:52')).toEqual({ hour: 20, minute: 52 });
    expect(parseLineTime('午前 8:52')).toEqual({ hour: 8, minute: 52 });
    expect(parseLineTime('午前12:00')).toEqual({ hour: 0, minute: 0 });
    expect(parseLineTime('午後12:30')).toEqual({ hour: 12, minute: 30 });
  });
  it('rejects what is not a time', () => {
    expect(parseLineTime('25:00')).toBeNull();
    expect(parseLineTime('8:60')).toBeNull();
    expect(parseLineTime('13:00 PM')).toBeNull();
    expect(parseLineTime('hello')).toBeNull();
    expect(parseLineTime('8:52 PM ')).toBeNull();
    expect(parseLineTime('')).toBeNull();
  });
});

import { parseLineDate, possibleReadings, resolveLineDate, type LineDate } from '../src/line';

describe('LINE: date lines', () => {
  it('reads Japanese and year-first forms', () => {
    expect(parseLineDate('2024/01/05(金)')).toEqual({ year: 2024, yearFirst: true, a: 1, b: 5, weekday: 5 });
    expect(parseLineDate('2024/01/05(Fri)')).toEqual({ year: 2024, yearFirst: true, a: 1, b: 5, weekday: 5 });
    expect(parseLineDate('2024/1/5')).toEqual({ year: 2024, yearFirst: true, a: 1, b: 5, weekday: null });
    expect(parseLineDate('2024.01.05 金曜日')).toMatchObject({ yearFirst: true, a: 1, b: 5, weekday: 5 });
    expect(parseLineDate('2024年1月5日(金)')).toMatchObject({ yearFirst: true, a: 1, b: 5, weekday: 5 });
    expect(parseLineDate('2024/01/05（金）')).toMatchObject({ a: 1, b: 5, weekday: 5 });
    expect(parseLineDate('2024-01-05')).toMatchObject({ yearFirst: true, a: 1, b: 5 });
  });
  it('reads English forms with the year last', () => {
    expect(parseLineDate('Fri, 01/05/2024')).toEqual({ year: 2024, yearFirst: false, a: 1, b: 5, weekday: 5 });
    expect(parseLineDate('Friday, 5/1/2024')).toEqual({ year: 2024, yearFirst: false, a: 5, b: 1, weekday: 5 });
    expect(parseLineDate('01/05/2024')).toEqual({ year: 2024, yearFirst: false, a: 1, b: 5, weekday: null });
  });
  it('does not take message rows or ordinary text for dates', () => {
    expect(parseLineDate('20:52\tYui\t2024/01/05')).toBeNull();
    expect(parseLineDate('see you on 2024/01/05')).toBeNull();
    expect(parseLineDate('2024/01/05 was fun, right?')).toBeNull();
    expect(parseLineDate('[LINE] Chat history with Yui')).toBeNull();
    expect(parseLineDate('2024/01/05 ok')).toBeNull();
    expect(parseLineDate('2024/01/05 楽しみ')).toBeNull();
    expect(parseLineDate('See, 01/05/2024')).toBeNull();
    expect(parseLineDate('')).toBeNull();
  });
  it('uses the weekday to tell day-first from month-first', () => {
    // 5 January 2024 was a Friday; 1 May 2024 was a Wednesday.
    expect(possibleReadings(parseLineDate('Fri, 01/05/2024') as LineDate)).toEqual({ dayFirst: false, monthFirst: true });
    expect(possibleReadings(parseLineDate('Wed, 01/05/2024') as LineDate)).toEqual({ dayFirst: true, monthFirst: false });
    expect(possibleReadings(parseLineDate('01/05/2024') as LineDate)).toEqual({ dayFirst: true, monthFirst: true });
    expect(possibleReadings(parseLineDate('25/12/2024') as LineDate)).toEqual({ dayFirst: true, monthFirst: false });
    expect(possibleReadings(parseLineDate('Mon, 01/05/2024') as LineDate)).toEqual({ dayFirst: false, monthFirst: false });
  });
  it('resolves a date under an order and refuses impossible dates', () => {
    expect(resolveLineDate(parseLineDate('2024/02/29(木)') as LineDate, 'dmy')).toEqual({ year: 2024, month: 2, day: 29 });
    expect(resolveLineDate(parseLineDate('2023/02/29') as LineDate, 'dmy')).toBeNull();
    expect(resolveLineDate(parseLineDate('Fri, 01/05/2024') as LineDate, 'mdy')).toEqual({ year: 2024, month: 1, day: 5 });
    expect(resolveLineDate(parseLineDate('Fri, 01/05/2024') as LineDate, 'dmy')).toEqual({ year: 2024, month: 5, day: 1 });
    expect(resolveLineDate(parseLineDate('12/25/2024') as LineDate, 'dmy')).toBeNull();
  });
});

import { classifyLine, lineCallSeconds } from '../src/line';

describe('LINE: kinds of message', () => {
  it('marks placeholders for non-text content as media, in English and Japanese', () => {
    for (const t of ['[Sticker]', '[スタンプ]', '[Photo]', '[写真]', '[Video]', '[動画]', '[File]', '[ファイル]', '[Voice message]',
      '[ボイスメッセージ]', '[Location]', '[位置情報]', '[Contact]', '[連絡先]', '[Album]', '[アルバム]', '[Poll]', '[投票]', '[Note]', '[ノート]']) {
      expect([t, classifyLine(t)]).toEqual([t, 'media']);
    }
    expect(classifyLine('[sticker]')).toBe('media');
    expect(classifyLine(' [Photo] ')).toBe('media');
  });
  it('marks call rows as calls: answered, missed, cancelled', () => {
    for (const t of ['☎ Call time 3:21', '☎ 通話時間 3:21', '☎ Missed call', '☎ 不在着信', '☎ Canceled call', '☎ 通話をキャンセルしました',
      '☎ No answer', '☎ 応答なし', '[Voice call]', '[ビデオ通話]']) {
      expect([t, classifyLine(t)]).toEqual([t, 'call']);
    }
  });
  it('marks unsent notices as deleted', () => {
    expect(classifyLine('メッセージの送信を取り消しました')).toBe('deleted');
    expect(classifyLine('ゆいがメッセージの送信を取り消しました')).toBe('deleted');
    expect(classifyLine('Yui unsent a message.')).toBe('deleted');
    expect(classifyLine('You unsent a message')).toBe('deleted');
  });
  it('leaves ordinary text alone, even when it mentions the same words', () => {
    expect(classifyLine('こんにちは')).toBe('text');
    expect(classifyLine('[Photo] of us?')).toBe('text');
    expect(classifyLine('写真送るね')).toBe('text');
    expect(classifyLine('i missed your call ☎')).toBe('text');
    expect(classifyLine('[スタンプ]かわいい')).toBe('text');
  });
});

describe('LINE: call lengths', () => {
  it('reads minutes:seconds and hours:minutes:seconds', () => {
    expect(lineCallSeconds('☎ Call time 3:21')).toBe(201);
    expect(lineCallSeconds('☎ 通話時間 0:45')).toBe(45);
    expect(lineCallSeconds('☎ 通話時間 1:02:03')).toBe(3723);
    expect(lineCallSeconds('☎ Call time 12:00')).toBe(720);
  });
  it('is null for calls without a length and for other text', () => {
    expect(lineCallSeconds('☎ 不在着信')).toBeNull();
    expect(lineCallSeconds('☎ Missed call')).toBeNull();
    expect(lineCallSeconds('call me at 3:21')).toBeNull();
  });
});
