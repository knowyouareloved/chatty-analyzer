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
  it('takes only a real weekday name after a date, not a word that starts like one', () => {
    // Found in review: 日本橋 starts with 日 (Sunday) and "sunny" with "sun", so a message
    // line like these opened a new day and every later message that day got the wrong date.
    for (const text of ['2024/01/08 日本橋で', '2024/01/08 月曜の件', '2024/01/08 sunny', '2024/01/08 Monica', '2024/01/08 火事', 'Sunny, 01/08/2024', 'Marc, 01/08/2024']) {
      expect([text, parseLineDate(text)]).toEqual([text, null]);
    }
    for (const text of ['2024/01/08(月)', '2024/01/08 月曜', '2024/01/08 月曜日', '2024/01/08 Mon', '2024/01/08 Mon.', '2024/01/08 MONDAY', 'Monday, 01/08/2024', 'Mon., 01/08/2024', 'mon 01/08/2024']) {
      expect([text, parseLineDate(text)?.weekday]).toEqual([text, 1]);
    }
    expect(parseLineDate('2024/09/05 Thurs')?.weekday).toBe(4);
    expect(parseLineDate('2024/09/03 Tues')?.weekday).toBe(2);
  });
  it('keeps the day when a message line begins with a date', () => {
    const r = parseLineLines('2024/01/05(金)\n20:52\tゆい\t予定は\n2024/01/08 日本橋で\n20:53\tひろ\tok'.split('\n'));
    expect(r.messages.map((m) => `${m.iso} ${m.text}`)).toEqual(['2024-01-05T20:52:00 予定は\n2024/01/08 日本橋で', '2024-01-05T20:53:00 ok']);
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
    expect(classifyLine('unsent a message.')).toBe('deleted');
  });
  it('does not call a sentence that ends with the notice a deleted message', () => {
    // Found in review: any text ending in "unsent a message." counted as deleted.
    expect(classifyLine('i think he unsent a message.')).toBe('text');
    expect(classifyLine('lol you unsent a message')).toBe('text');
    expect(classifyLine('さっきなんでメッセージの送信を取り消しました？')).toBe('text');
    expect(classifyLine('え、ゆいがメッセージの送信を取り消しましたって出てる')).toBe('text');
    expect(classifyLine('誰かがメッセージの送信を取り消しました')).toBe('deleted'); // a name we cannot check
  });
  it('knows the plural placeholders too', () => {
    for (const t of ['[Photos]', '[Videos]', '[Albums]', '[Stickers]', '[Files]', '[Notes]']) {
      expect([t, classifyLine(t)]).toEqual([t, 'media']);
    }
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

import { parseLineLines } from '../src/line';

const line = (text: string, forced?: 'dmy' | 'mdy') => parseLineLines(text.split('\n'), forced);
const brief = (text: string) => line(text).messages.map((m) => `${m.iso} ${m.sender} [${m.kind}] ${m.text}`);

describe('LINE: rows into messages', () => {
  it('reads a Japanese export: header, day blocks, rows', () => {
    const r = line('[LINE] ゆいとのトーク履歴\n保存日時：2024/01/06 09:00\n\n2024/01/05(金)\n20:52\tゆい\tこんにちは\n20:53\tひろ\tやあ\n\n2024/01/06(土)\n08:00\tゆい\tおはよう\n');
    expect(r).toMatchObject({ dateOrder: 'ymd', dateOrderDecided: true, linesUnparsed: 0 });
    expect(brief('2024/01/05(金)\n20:52\tゆい\tこんにちは\n20:53\tひろ\tやあ\n\n2024/01/06(土)\n08:00\tゆい\tおはよう')).toEqual([
      '2024-01-05T20:52:00 ゆい [text] こんにちは', '2024-01-05T20:53:00 ひろ [text] やあ', '2024-01-06T08:00:00 ゆい [text] おはよう',
    ]);
  });
  it('reads an English export with 12-hour times, month-first proven by the weekday', () => {
    const r = line('[LINE] Chat history with Yui\nSaved on: 01/06/2024, 09:00\n\nFri, 01/05/2024\n8:52 PM\tYui\thello\n8:53 PM\tHiro\they\n');
    expect(r).toMatchObject({ dateOrder: 'mdy', dateOrderDecided: true, linesUnparsed: 0 });
    expect(r.messages.map((m) => m.iso)).toEqual(['2024-01-05T20:52:00', '2024-01-05T20:53:00']);
  });
  it('asks when a year-last date reads both ways, and obeys an explicit order', () => {
    const text = '01/05/2024\n20:52\tYui\thello\n20:53\tHiro\they';
    expect(line(text)).toMatchObject({ dateOrder: 'mdy', dateOrderDecided: false });
    expect(line(text, 'dmy').messages[0]?.iso).toBe('2024-05-01T20:52:00');
    expect(line(text, 'dmy')).toMatchObject({ dateOrder: 'dmy', dateOrderDecided: true });
    expect(line('2024/01/05\n20:52\tYui\thello', 'dmy')).toMatchObject({ dateOrder: 'ymd', dateOrderDecided: true });
  });
  it('joins a quoted multi-line message, removes the wrapping quotes and un-doubles inner ones', () => {
    expect(brief('2024/01/05(金)\n20:52\tゆい\t"1行目\n2行目\n\n4行目 ""引用"""\n20:53\tひろ\tok')).toEqual([
      '2024-01-05T20:52:00 ゆい [text] 1行目\n2行目\n\n4行目 "引用"', '2024-01-05T20:53:00 ひろ [text] ok',
    ]);
  });
  it('keeps a row-looking line inside an open quote as part of the message', () => {
    expect(brief('2024/01/05(金)\n20:52\tゆい\t"予定\n21:00\t映画\tスタート"\n20:53\tひろ\tok')).toEqual([
      '2024-01-05T20:52:00 ゆい [text] 予定\n21:00\t映画\tスタート', '2024-01-05T20:53:00 ひろ [text] ok',
    ]);
  });
  it('joins unquoted continuation lines too (some versions do not quote)', () => {
    expect(brief('2024/01/05(金)\n20:52\tゆい\t買い物リスト\n・牛乳\n・たまご\n20:53\tひろ\tok')).toEqual([
      '2024-01-05T20:52:00 ゆい [text] 買い物リスト\n・牛乳\n・たまご', '2024-01-05T20:53:00 ひろ [text] ok',
    ]);
  });
  it('leaves a one-line message that merely starts with a quote alone', () => {
    expect(brief('2024/01/05(金)\n20:52\tYui\t"hello" she said\n20:53\tHiro\t"ok"')).toEqual([
      '2024-01-05T20:52:00 Yui [text] "hello" she said', '2024-01-05T20:53:00 Hiro [text] "ok"',
    ]);
  });
  it('does not let a one-line message with an unclosed quote swallow the rows after it', () => {
    expect(brief('2024/01/05(金)\n20:52\tYui\t"unclosed\n20:53\tHiro\tok\n20:54\tYui\t"two\nlines"\n20:55\tHiro\tsay "x')).toEqual([
      '2024-01-05T20:52:00 Yui [text] "unclosed', '2024-01-05T20:53:00 Hiro [text] ok', '2024-01-05T20:54:00 Yui [text] two\nlines',
      '2024-01-05T20:55:00 Hiro [text] say "x',
    ]);
  });
  it('ends a message at a blank line before a new day even if its quote never closed', () => {
    expect(brief('2024/01/05(金)\n20:52\tYui\t"oops no closing quote\n\n2024/01/06(土)\n08:00\tHiro\tmorning')).toEqual([
      '2024-01-05T20:52:00 Yui [text] "oops no closing quote', '2024-01-06T08:00:00 Hiro [text] morning',
    ]);
  });
  it('drops two-field system rows, but keeps an unsent notice of someone in the chat as deleted', () => {
    expect(brief('2024/01/05(金)\n20:50\tゆいが参加しました。\n20:52\tゆい\tやあ\n20:53\tひろ\tやあ\n20:54\tゆいがメッセージの送信を取り消しました\n20:55\tYou unsent a message.')).toEqual([
      '2024-01-05T20:52:00 ゆい [text] やあ', '2024-01-05T20:53:00 ひろ [text] やあ', '2024-01-05T20:54:00 ゆい [deleted] ゆいがメッセージの送信を取り消しました',
    ]);
  });
  it('classifies stickers, photos and calls in rows', () => {
    expect(line('2024/01/05(金)\n20:52\tゆい\t[スタンプ]\n20:53\tひろ\t[写真]\n20:54\tゆい\t☎ 通話時間 3:21\n20:58\tひろ\t☎ 不在着信\n20:59\tゆい\tメッセージの送信を取り消しました')
      .messages.map((m) => m.kind)).toEqual(['media', 'media', 'call', 'call', 'deleted']);
  });
  it('counts rows before the first date, impossible dates and stray text as unparsed', () => {
    const r = line('stray text\n20:52\tYui\tno date yet\n2023/02/30\n20:53\tYui\tno such day\n2024/01/05\n25:00\tYui\tnot a time, so a stray line\n20:54\tYui\tfine');
    expect(r.messages.map((m) => m.text)).toEqual(['fine']);
    expect(r.linesUnparsed).toBe(5);
  });
  it('trims spaces around names and keeps tabs inside the text', () => {
    expect(brief('2024/01/05\n20:52\t ゆい \ta\tb')).toEqual(['2024-01-05T20:52:00 ゆい [text] a\tb']);
  });
});

import { parseChat } from '../src/index';
import { looksLikeLine } from '../src/line';

describe('LINE: detection and parseChat', () => {
  it('recognises the header, or a date line followed by a row', () => {
    expect(looksLikeLine(['[LINE] Chat history with Yui', 'Saved on: 01/06/2024, 09:00'])).toBe(true);
    expect(looksLikeLine(['', '[LINE] ゆいとのトーク履歴'])).toBe(true);
    expect(looksLikeLine(['2024/01/05(金)', '20:52\tゆい\tこんにちは'])).toBe(true);
    expect(looksLikeLine(['2024/01/05(金)', 'not a row'])).toBe(false);
    expect(looksLikeLine(['20:52\tゆい\tno date line above'])).toBe(false);
    expect(looksLikeLine(['2024/01/05(金)', '20:52\tゆい\tこんにちは'], 1)).toBe(false); // one WhatsApp line explains as much
    expect(looksLikeLine(['2024/01/05(金)', '20:52\tゆい\tこんにちは', '20:53\tひろ\tやあ'], 1)).toBe(true);
    expect(looksLikeLine(['hello', 'world'])).toBe(false);
    expect(looksLikeLine([])).toBe(false);
  });
  it('parseChat returns source "line" and year-first order for a Japanese export', () => {
    const r = parseChat('[LINE] ゆいとのトーク履歴\r\n保存日時：2024/01/06 09:00\r\n\r\n2024/01/05(金)\r\n20:52\tゆい\tこんにちは\r\n20:53\tひろ\tやあ\r\n');
    expect(r).toMatchObject({ source: 'line', dateOrder: 'ymd', dateOrderDecided: true, linesRead: 6, linesUnparsed: 0 });
    expect(r.messages.map((m) => m.sender)).toEqual(['ゆい', 'ひろ']);
  });
  it('parseChat passes an explicit date order on to year-last LINE dates', () => {
    const text = '[LINE] Chat history with Yui\n\n01/05/2024\n20:52\tYui\thello\n';
    expect(parseChat(text)).toMatchObject({ source: 'line', dateOrder: 'mdy', dateOrderDecided: false });
    expect(parseChat(text, { dateOrder: 'dmy' }).messages[0]?.iso).toBe('2024-05-01T20:52:00');
  });
  it('a WhatsApp chat that quotes LINE-looking text stays WhatsApp', () => {
    const r = parseChat('[09/11/2024, 20:52:13] Ana: look\n2024/01/05(金)\n20:52\tゆい\tこんにちは\n[09/11/2024, 20:53:01] Ben: ok\n');
    expect(r.source).toBe('whatsapp-ios');
    expect(r.messages).toHaveLength(2);
  });
});

import { readFileSync } from 'node:fs';
import { computeStats, participants, readExport } from '../src/index';

const fixture = (name: string): Uint8Array => new Uint8Array(readFileSync(new URL(`./fixtures/${name}`, import.meta.url)));

// Synthetic fixture written to the published descriptions of the format (see the note at the top).
describe('LINE: the Japanese fixture (tests/fixtures/line-ja.txt)', () => {
  const parsed = parseChat(readExport(fixture('line-ja.txt'), 'line-ja.txt').text);
  const kinds = (k: string) => parsed.messages.filter((m) => m.kind === k).length;

  it('is read as a LINE export with every line accounted for', () => {
    expect(parsed).toMatchObject({ source: 'line', dateOrder: 'ymd', dateOrderDecided: true, linesUnparsed: 0 });
    expect(parsed.linesRead).toBe(55);
    expect(parsed.messages).toHaveLength(41); // 40 rows with a sender + 1 unsent notice
  });
  it('has two people and the right kinds', () => {
    expect(participants(parsed.messages)).toEqual([{ name: 'さくら', count: 22 }, { name: 'はると', count: 19 }]);
    expect([kinds('text'), kinds('media'), kinds('call'), kinds('deleted')]).toEqual([30, 7, 3, 1]);
  });
  it('joins the quoted four-line message and removes its quotes', () => {
    const m = parsed.messages.find((x) => x.iso === '2025-04-04T21:07:00');
    expect(m?.text).toBe('土曜がいいな\n14時の回はどう？\n\n終わったらカフェ行きたい');
  });
  it('turns the unsent notice into a deleted message from さくら and drops the group-call notice', () => {
    expect(parsed.messages.find((x) => x.kind === 'deleted')).toMatchObject({ sender: 'さくら', iso: '2025-04-05T10:20:00' });
    expect(parsed.messages.some((x) => x.text.includes('グループ通話'))).toBe(false);
  });
  it('feeds computeStats like any other chat', () => {
    const s = computeStats(parsed.messages, { me: 'はると' });
    expect(s.people).toEqual({ A: 'さくら', B: 'はると' });
    expect(s.totals).toMatchObject({ messages: 41, days_active: 4, longest_silence_days: 1, longest_streak_days: 2 });
    expect(s.kinds.A).toEqual({ text: 16, media: 4, deleted: 1, call: 1 });
    expect(s.months).toEqual(['2025-04']);
  });
});

describe('LINE: the English fixture (tests/fixtures/line-en.txt)', () => {
  const parsed = parseChat(readExport(fixture('line-en.txt'), 'line-en.txt').text);
  const kinds = (k: string) => parsed.messages.filter((m) => m.kind === k).length;

  it('is read as a LINE export; month-first is proven by the weekday names', () => {
    // "Sat, 03/01/2025": 1 March 2025 was a Saturday, 3 January 2025 a Friday.
    expect(parsed).toMatchObject({ source: 'line', dateOrder: 'mdy', dateOrderDecided: true, linesUnparsed: 0, linesRead: 36 });
    expect(parsed.messages[0]?.iso).toBe('2025-03-01T09:05:00');
    expect(parsed.messages[parsed.messages.length - 1]?.iso).toBe('2025-03-04T22:46:00');
  });
  it('converts 12-hour times, including just after midnight and noon', () => {
    const at = (text: string) => parsed.messages.find((m) => m.text === text)?.iso;
    expect(at('haha yes')).toBe('2025-03-02T00:12:00');
    expect(at('lunch at noon?')).toBe('2025-03-04T12:00:00');
    expect(at('gn')).toBe('2025-03-01T23:50:00');
  });
  it('has two people and the right kinds', () => {
    expect(participants(parsed.messages)).toEqual([{ name: 'Mina', count: 13 }, { name: 'Ken', count: 13 }]);
    expect([kinds('text'), kinds('media'), kinds('call'), kinds('deleted')]).toEqual([15, 7, 3, 1]) // 25 rows with a sender + 1 unsent notice;
  });
  it('joins the quoted two-line message, keeps the unsent notice as deleted, drops "joined"', () => {
    expect(parsed.messages.find((m) => m.iso === '2025-03-02T00:10:00')?.text).toBe('still awake?\nsorry, i know it is late');
    expect(parsed.messages.find((m) => m.kind === 'deleted')).toMatchObject({ sender: 'Mina', text: 'Mina unsent a message.' });
    expect(parsed.messages.some((m) => m.text.includes('joined'))).toBe(false);
  });
  it('gets English phrase counts from computeStats', () => {
    const s = computeStats(parsed.messages, { me: 'Ken' });
    expect(s.people).toEqual({ A: 'Mina', B: 'Ken' });
    expect(s.lexicon['goodnight']).toEqual({ A: 1, B: 1 });
    expect(s.lexicon['sorry']).toEqual({ B: 1, A: 1 });
    expect(s.lexicon['not that deep']).toEqual({ B: 1 });
    expect(s.monthly['2025-03']?.affection).toEqual({ A: 1, B: 1 });
  });
});

describe('LINE: call minutes in the stats (an addition to the reference shape)', () => {
  it('adds line_call_minutes for LINE calls and leaves call_minutes as the reference computes it', () => {
    const ja = computeStats(parseChat(readExport(fixture('line-ja.txt'), 'line-ja.txt').text).messages, { me: 'はると' });
    // はると: 12:34 -> 12.6 min. さくら: 1:02:03 -> 62.0 min (rounded to 0.1). The missed call has no length.
    expect(ja.line_call_minutes).toEqual({ B: 12.6, A: 62 });
    expect(ja.call_minutes).toEqual({ B: 0, A: 0 });
    expect(Object.keys(ja).indexOf('line_call_minutes')).toBe(14); // right after the 14 reference keys
  });
  it('does not add the key to a chat without LINE calls', () => {
    const s = computeStats(parseChat('[01/03/2025, 09:00:00] Ana: hi\n[01/03/2025, 09:01:00] Ben: \u200eVoice call, \u200e12 min').messages);
    expect('line_call_minutes' in s).toBe(false);
    expect(s.call_minutes).toEqual({ B: 12 }); // Ben, the second person, made the call
  });
});
