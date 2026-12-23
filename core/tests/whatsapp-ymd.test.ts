import { describe, expect, it } from 'vitest';
import { computeStats, parseChat } from '../src/index';
import { classifyJapanese } from '../src/whatsapp-ymd';

// Synthetic, from what is known of the format; not checked against a real export.
const IOS = `[2024/01/13 10:00:00] さくら: \u200eメッセージと通話はエンドツーエンドで暗号化されています。
[2024/01/13 10:00:05] さくら: おはよう
[2024/01/13 10:01:00] はると: おはよう！
二行目もある
[2024/01/13 午後1:02:03] さくら: \u200e画像は含まれていません
[2024/01/13 13:05:00] はると: \u200e音声通話、\u200e12分
[2024/01/13 13:30:00] さくら: このメッセージは削除されました
[2024/01/13 25:00:00] さくら: ありえない時刻`;
const ANDROID = `2024/01/13 10:00 - メッセージと通話はエンドツーエンドで暗号化されています。
2024/01/13 10:00 - さくら: おはよう
2024/01/13, 10:01 - はると: <メディアは含まれていません>
2024/01/14 09:00 - さくらさんが電話番号を変更しました
2024/01/14 09:01 - さくら: 見て: これ`;

describe('WhatsApp with the year first', () => {
  it('reads the iPhone layout', () => {
    const p = parseChat(IOS);
    expect(p).toMatchObject({ source: 'whatsapp-ios', dateOrder: 'ymd', dateOrderDecided: true, linesUnparsed: 1 });
    expect(p.messages.map((m) => [m.iso, m.sender, m.kind, m.text.replace(/\u200e/g, '')])).toEqual([
      ['2024-01-13T10:00:05', 'さくら', 'text', 'おはよう'], ['2024-01-13T10:01:00', 'はると', 'text', 'おはよう！\n二行目もある'], ['2024-01-13T13:02:03', 'さくら', 'media', '画像は含まれていません'],
      ['2024-01-13T13:05:00', 'はると', 'call', '音声通話、12 min'], ['2024-01-13T13:30:00', 'さくら', 'deleted', 'このメッセージは削除されました'],
    ]);
    expect(computeStats(p.messages, { me: 'はると' }).call_minutes).toEqual({ B: 12 });
  });
  it('reads the Android layout, and keeps notices out of the messages', () => {
    const p = parseChat(ANDROID);
    expect(p.source).toBe('whatsapp-android');
    expect(p.messages.map((m) => [m.sender, m.kind, m.text])).toEqual([['さくら', 'text', 'おはよう'], ['はると', 'media', '<メディアは含まれていません>'], ['さくら', 'text', '見て: これ']]);
  });
  it('reads dates written with dashes, and AM and PM', () => {
    expect(parseChat('2024-01-13, 10:00 - Ana: hej\n2024-01-13, 10:01 - Bo: hej').messages.map((m) => m.iso)).toEqual(['2024-01-13T10:00:00', '2024-01-13T10:01:00']);
    expect(parseChat('[2024/1/3 1:02:03 PM] A: x\n[2024/1/3 午前12:00:00] B: y').messages.map((m) => m.iso.slice(5, 16))).toEqual(['01-03T13:02', '01-03T00:00']);
  });
  it('changes nothing for a chat that only quotes such a line', () => {
    const usual = '[13/01/2024, 10:00:00] A: look\n[2024/01/13 10:00:00] B: quoted\n[13/01/2024, 10:01:00] B: ok';
    expect(parseChat(usual).messages.map((m) => m.text)).toEqual(['look\n[2024/01/13 10:00:00] B: quoted', 'ok']);
  });
  it('divergence: the Python reference finds no message in such a file, and this does', () => {
    expect(parseChat(IOS).messages.length).toBe(5); // reference: 0
  });
  it('does not take a sentence about a photo for a photo', () => {
    for (const t of ['画像送って', 'この写真は最高', '通話しよう', '電話していい？', '動画見た？', 'メッセージ削除した？']) expect(classifyJapanese(t), t).toBe('text');
    for (const [t, k] of [['スタンプは含まれていません', 'media'], ['不在着信', 'call'], ['ビデオ通話 5分', 'call'], ['image omitted', 'media']] as const) expect(classifyJapanese(t), t).toBe(k);
  });
  it('stays quick on a hostile line', () => {
    const t = performance.now();
    parseChat(`[2024/01/13 10:00:00] ${'a'.repeat(200_000)}\n${'2024/01/13 '.repeat(20_000)}\n`.repeat(3));
    expect(performance.now() - t).toBeLessThan(2000);
  });
});
