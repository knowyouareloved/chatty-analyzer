// LINE chat exports ("Export chat history" / 「トーク履歴を送信」 in the phone app).
//
// IMPORTANT, PLEASE READ: this parser was written from PUBLISHED DESCRIPTIONS of the format
// (LINE's help pages and the open-source parsers `line-chat-parser` on npm and `linelog2py`
// on PyPI). It has NOT yet been checked against a real export from the owner's phone. The
// fixtures in core/tests/fixtures/line-*.txt are synthetic, written to those descriptions.
// When a real export disagrees with this file, the real export is right.
//
// The format as described:
//
//   [LINE] Chat history with Yui            [LINE] ゆいとのトーク履歴
//   Saved on: 01/05/2024, 21:30             保存日時：2024/01/05 21:30
//   (blank)
//   Fri, 01/05/2024                         2024/01/05(金)
//   20:52<TAB>Yui<TAB>hello                 20:52<TAB>ゆい<TAB>こんにちは
//   8:52 PM<TAB>Hiro<TAB>"two               午後8:52<TAB>ひろ<TAB>"2行の
//   lines"                                  メッセージ"
//   20:55<TAB>Yui joined the chat.          (a system row: two fields, no sender)
//   20:56<TAB>Yui<TAB>[Sticker]             20:56<TAB>ゆい<TAB>[スタンプ]
//   20:57<TAB>Hiro<TAB>☎ Call time 3:21     20:57<TAB>ひろ<TAB>☎ 通話時間 3:21
//
// Variants handled (each has a test in core/tests/line.test.ts):
//   * header lines in English or Japanese, or no header at all (pasted text);
//   * date lines `2024/01/05(金)`, `2024/01/05(Fri)`, `2024/1/5`, `2024.01.05 金曜日`,
//     `2024年1月5日(金)`, and `Fri, 01/05/2024` / `Friday, 5/1/2024` (day-first or month-first
//     is decided from the weekday name and from numbers above 12);
//   * times `20:52`, `8:52 PM`, `8:52PM`, `PM 8:52`, `午後8:52`, `午前 8:52`;
//   * multi-line messages wrapped in double quotes (inner quotes doubled), blank lines inside;
//   * system rows with two fields (dropped), including "unsent a message" notices, which
//     become a deleted message when they start with the name of someone in the chat;
//   * placeholders for stickers, photos, videos, files, voice messages, locations, contacts,
//     albums, notes and polls in English and Japanese (kind 'media');
//   * call rows starting with ☎, with or without a duration, answered, missed or cancelled
//     (kind 'call'), and unsent-message notices (kind 'deleted').
import { pyInt } from './py';

/** Hour and minute of a LINE time field, or null when the field is not a time. */
export function parseLineTime(field: string): { hour: number; minute: number } | null {
  const m = TIME.exec(field);
  if (!m) return null;
  let hour = pyInt(m[3] as string);
  const minute = pyInt(m[4] as string);
  const half = (m[1] ?? m[2] ?? m[5] ?? '').toLowerCase().replaceAll('.', '');
  if (half !== '') {
    if (hour > 12) return null;
    hour = (hour % 12) + (half === 'pm' || half === '午後' ? 12 : 0);
  }
  return hour <= 23 && minute <= 59 ? { hour, minute } : null;
}

// 午前/午後 or AM/PM before the time, or AM/PM after it.
const TIME = /^(?:(午前|午後)\s?|([AaPp]\.?[Mm]\.?)\s)?(\d{1,2}):(\d{2})(?:\s?([AaPp]\.?[Mm]\.?))?$/;
