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
//     a one-line message that merely starts with a quotation mark is left as one line;
//   * system rows with two fields (dropped), including "unsent a message" notices, which
//     become a deleted message when they start with the name of someone in the chat;
//   * placeholders for stickers, photos, videos, files, voice messages, locations, contacts,
//     albums, notes and polls in English and Japanese (kind 'media');
//   * call rows starting with ☎, with or without a duration, answered, missed or cancelled
//     (kind 'call'), and unsent-message notices (kind 'deleted').
import type { DateOrder, Kind, Message } from './model';
import { pyInt, pyStrip } from './py';
import { wallTime, type WallTime } from './time';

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

/** A date line that opens a day block, before deciding how its numbers read. */
export interface LineDate {
  year: number;
  /** Year-first lines (2024/01/05) are month then day. Slash lines with the year last
   *  (01/05/2024) are `a`/`b` in an order the export has to prove. */
  yearFirst: boolean;
  a: number;
  b: number;
  /** 0 = Sunday … 6 = Saturday, when the line names a weekday. */
  weekday: number | null;
}

const YEAR_FIRST = /^(\d{4})\s?[/.\-年]\s?(\d{1,2})\s?[/.\-月]\s?(\d{1,2})日?\s*[(（]?\s*([^\d\s()（）]{1,10})?\s*[)）]?$/;
const YEAR_LAST = /^(?:([A-Za-z]{3,9})\.?,?\s+)?(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
// A whole weekday name and nothing else: "Fri", "Fri.", "Friday", "Tues", "Thurs"; 金, 金曜,
// 金曜日. A word that only starts like one ("sunny", 日本橋) is ordinary message text.
const WEEKDAYS_EN: readonly (readonly string[])[] = [
  ['sun', 'sunday'], ['mon', 'monday'], ['tue', 'tues', 'tuesday'], ['wed', 'wednesday'],
  ['thu', 'thur', 'thurs', 'thursday'], ['fri', 'friday'], ['sat', 'saturday'],
];
const WEEKDAY_JA = /^([日月火水木金土])(?:曜日?)?$/;

function weekdayIndex(name: string | undefined): number | null {
  if (!name) return null;
  const lower = name.toLowerCase().replace(/\.$/, '');
  const en = WEEKDAYS_EN.findIndex((names) => names.includes(lower));
  if (en >= 0) return en;
  const ja = WEEKDAY_JA.exec(name);
  return ja ? '日月火水木金土'.indexOf(ja[1] as string) : null;
}

/** Recognise a date line; null for anything else (rows always contain a TAB, dates never). */
export function parseLineDate(line: string): LineDate | null {
  if (line.includes('\t')) return null;
  const text = line.trim();
  const yf = YEAR_FIRST.exec(text);
  // Whatever follows the date must be a weekday name, or "2024/01/05 ok" inside a message
  // would open a new day.
  if (yf && (yf[4] === undefined || weekdayIndex(yf[4]) !== null)) {
    return { year: Number(yf[1]), yearFirst: true, a: Number(yf[2]), b: Number(yf[3]), weekday: weekdayIndex(yf[4]) };
  }
  const yl = YEAR_LAST.exec(text);
  if (yl && (yl[1] === undefined || weekdayIndex(yl[1]) !== null)) return { year: Number(yl[4]), yearFirst: false, a: Number(yl[2]), b: Number(yl[3]), weekday: weekdayIndex(yl[1]) };
  return null;
}

function isRealDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1) return false;
  const d = new Date(Date.UTC(2000, month - 1, day));
  d.setUTCFullYear(year);
  return d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

function weekdayOf(year: number, month: number, day: number): number {
  const d = new Date(Date.UTC(2000, month - 1, day));
  d.setUTCFullYear(year);
  return d.getUTCDay();
}

/** Can this year-last date be read day-first / month-first? A reading is possible when the
 *  date exists and, if the line names a weekday, falls on that weekday. */
export function possibleReadings(d: LineDate): { dayFirst: boolean; monthFirst: boolean } {
  const fits = (month: number, day: number): boolean =>
    isRealDate(d.year, month, day) && (d.weekday === null || weekdayOf(d.year, month, day) === d.weekday);
  return { dayFirst: fits(d.b, d.a), monthFirst: fits(d.a, d.b) };
}

/** Year, month and day of a date line under the given order; null when that date does not exist. */
export function resolveLineDate(d: LineDate, order: 'dmy' | 'mdy'): { year: number; month: number; day: number } | null {
  const month = d.yearFirst || order === 'mdy' ? d.a : d.b;
  const day = d.yearFirst || order === 'mdy' ? d.b : d.a;
  return isRealDate(d.year, month, day) ? { year: d.year, month, day } : null;
}

// Placeholders LINE writes instead of content it cannot put in a text file.
const MEDIA_PLACEHOLDERS: ReadonlySet<string> = new Set([
  '[sticker]', '[スタンプ]', '[photo]', '[写真]', '[video]', '[動画]', '[file]', '[ファイル]',
  '[voice message]', '[ボイスメッセージ]', '[location]', '[位置情報]', '[contact]', '[連絡先]',
  '[album]', '[アルバム]', '[note]', '[ノート]', '[poll]', '[投票]', '[gif]', '[image]', '[画像]',
  '[stickers]', '[photos]', '[videos]', '[files]', '[albums]', '[notes]', '[images]',
]);
const CALL = /^(?:☎|\[(?:voice call|video call|音声通話|ビデオ通話)\])/i;
// An unsent notice is the whole text: the bare notice, or a name and the notice. A sentence
// that merely ends with the same words ("i think he unsent a message.") is a message.
const UNSENT_NOTICE_JA = /^(?:[^\s、。，,！!？?]{1,40}が)?メッセージの送信を取り消しました。?$/;
const UNSENT_NOTICE_EN = /^(?:(\S+(?: \S+){0,3}) )?unsent a message\.?$/i;
// Words that begin a sentence about someone unsending, never a display name on their own.
const NOT_A_NAME = /^(?:i|he|she|they|we|it|who|lol|and|but|so|then|why|omg|wait|someone|somebody)\b/i;

function isUnsentNotice(t: string): boolean {
  if (UNSENT_NOTICE_JA.test(t)) return true;
  const en = UNSENT_NOTICE_EN.exec(t);
  if (!en) return false;
  const who = en[1];
  return who === undefined || who.toLowerCase() === 'you' || !NOT_A_NAME.test(who);
}

/** The kind of a LINE message from its text (the analogue of the WhatsApp `classify`). */
export function classifyLine(text: string): Kind {
  const t = text.trim();
  if (MEDIA_PLACEHOLDERS.has(t.toLowerCase())) return 'media';
  if (CALL.test(t)) return 'call';
  if (isUnsentNotice(t)) return 'deleted';
  return 'text';
}

const CALL_LENGTH = /(?:(\d{1,3}):)?(\d{1,2}):(\d{2})\s*$/;

/** Length of a LINE call row in seconds ("☎ Call time 3:21", "☎ 通話時間 1:02:03"), or null
 *  for a missed or cancelled call and for anything that is not a call row. */
export function lineCallSeconds(text: string): number | null {
  if (!text.startsWith('☎')) return null;
  const m = CALL_LENGTH.exec(text);
  if (!m) return null;
  return Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

const HEADER = /^\[LINE\]|^(?:Saved on|Saved at|保存日時)\s*[:：]/i;
const UNSENT_JA = 'がメッセージの送信を取り消しました';
const UNSENT_EN = ' unsent a message';

/** Who a two-field "… unsent a message." row is about, or null. Plain suffix checks: the
 *  regex this replaces retried at every space of a long run of spaces (quadratic). */
function unsentBy(text: string): string | null {
  if (text.endsWith(UNSENT_JA)) return text.slice(0, -UNSENT_JA.length) || null;
  const t = text.endsWith('.') ? text.slice(0, -1) : text;
  if (t.length > UNSENT_EN.length && t.slice(-UNSENT_EN.length).toLowerCase() === UNSENT_EN) {
    return t.slice(0, -UNSENT_EN.length).trimEnd() || null;
  }
  return null;
}

export interface LineParse {
  /** Messages in file order; two-field system rows are left out. */
  messages: Message[];
  dateOrder: DateOrder;
  dateOrderDecided: boolean;
  linesUnparsed: number;
}

interface Row {
  time: WallTime;
  /** null for a two-field system row. */
  sender: string | null;
  parts: string[];
}

const countQuotes = (s: string): number => s.split('"').length - 1;

/** Decide how the dates of the export read. Year-first dates need no decision ('ymd').
 *  Year-last dates vote with their weekday names and with numbers above 12; when nothing
 *  proves it the answer is month-first (LINE's US English style) and `decided` is false. */
export function lineDateOrder(dates: readonly LineDate[], forced?: 'dmy' | 'mdy'): { order: DateOrder; decided: boolean } {
  const yearLast = dates.filter((d) => !d.yearFirst);
  if (yearLast.length === 0) return { order: 'ymd', decided: true };
  if (forced) return { order: forced, decided: true };
  let dayFirst = 0;
  let monthFirst = 0;
  for (const d of yearLast) {
    const r = possibleReadings(d);
    if (r.dayFirst && !r.monthFirst) dayFirst++;
    if (r.monthFirst && !r.dayFirst) monthFirst++;
  }
  if (dayFirst > monthFirst) return { order: 'dmy', decided: true };
  return { order: 'mdy', decided: monthFirst > dayFirst };
}

/** Parse the lines of a LINE export. */
export function parseLineLines(lines: readonly string[], forced?: 'dmy' | 'mdy'): LineParse {
  const dates: LineDate[] = [];
  for (const line of lines) {
    const d = parseLineDate(line);
    if (d) dates.push(d);
  }
  const { order, decided } = lineDateOrder(dates, forced);
  const slashOrder = order === 'dmy' ? 'dmy' : 'mdy';

  const rows: Row[] = [];
  let day: { year: number; month: number; day: number } | null = null;
  let open: Row | null = null; // the message that continuation lines belong to
  let quoteOpen = false; // inside a "multi-line message" whose closing quote has not come yet
  let unparsed = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] as string;
    const next = lines[i + 1];
    const nextIsDate = next !== undefined && parseLineDate(next) !== null;
    if (quoteOpen && open) {
      // A blank line and then a new day ends a message even if its quote never closed.
      if (!(line === '' && (nextIsDate || next === undefined))) {
        open.parts.push(line);
        if (countQuotes(line) % 2 === 1) quoteOpen = false; // an odd number of quotes closes it
        continue;
      }
      quoteOpen = false;
    }
    if (line.trim() === '') {
      // Blank: part of a message only when more of that message follows.
      const more = next !== undefined && next.trim() !== '' && !nextIsDate && rowOf(next) === null && !HEADER.test(next);
      if (open && more) open.parts.push(line);
      continue;
    }
    if (HEADER.test(line) && day === null) continue;
    const date = parseLineDate(line);
    if (date) {
      day = resolveLineDate(date, slashOrder);
      if (day === null) unparsed++;
      open = null;
      continue;
    }
    const row = rowOf(line);
    if (row === null) {
      if (open) open.parts.push(line);
      else unparsed++;
      continue;
    }
    const time = day ? wallTime(day.year, day.month, day.day, row.hour, row.minute, 0) : null;
    if (time === null) {
      unparsed++;
      open = null;
      continue;
    }
    if (row.sender === null) {
      rows.push({ time, sender: null, parts: [row.text] });
      open = null;
      continue;
    }
    open = { time, sender: pyStrip(row.sender), parts: [row.text] };
    rows.push(open);
    quoteOpen = row.text.startsWith('"') && countQuotes(row.text) % 2 === 1 && closesLater(lines, i);
  }

  const names = new Set<string>();
  for (const r of rows) if (r.sender !== null) names.add(r.sender);
  const messages: Message[] = [];
  for (const r of rows) {
    let sender = r.sender;
    let text = r.parts.join('\n');
    let kind: Kind | undefined;
    if (sender === null) {
      // A system row. "Yui unsent a message." is the one kind that belongs to a person.
      const who = unsentBy(text);
      if (who === null || !names.has(who)) continue;
      sender = who;
      kind = 'deleted';
    } else if (r.parts.length > 1 && text.length >= 2 && text.startsWith('"') && text.endsWith('"')) {
      text = text.slice(1, -1).replaceAll('""', '"');
    }
    messages.push({ ts: r.time.ts, iso: r.time.iso, sender, text, kind: kind ?? classifyLine(text) });
  }
  return { messages, dateOrder: order, dateOrderDecided: decided, linesUnparsed: unparsed };
}

const LOOK_AHEAD = 2000;

/** A row whose text starts with a quote and has an odd number of quotes is either the first
 *  line of a wrapped multi-line message, or one line that someone began with a quotation mark
 *  and never closed. It is the first only if the next line with an odd number of quotes ends
 *  with a quote (the closing one) before the day ends. Found by the property tests: without
 *  this check a message like `"unclosed` swallowed every row after it. */
function closesLater(lines: readonly string[], from: number): boolean {
  const end = Math.min(lines.length, from + 1 + LOOK_AHEAD);
  for (let j = from + 1; j < end; j++) {
    const line = lines[j] as string;
    if (line === '' && (j + 1 >= lines.length || parseLineDate(lines[j + 1] as string) !== null)) return false;
    if (countQuotes(line) % 2 === 1) return endsWithClosingQuote(line);
  }
  return false;
}

/** Inner quotes are doubled, so a line ends the wrapped message when it ends with an odd
 *  number of quotes: `lines"` does, and so does a quoted word followed by the closing quote
 *  (three quotes). A first line that merely ends in a quoted word (two quotes) does not. */
function endsWithClosingQuote(line: string): boolean {
  let n = 0;
  while (n < line.length && line.charCodeAt(line.length - 1 - n) === 34) n++;
  return n % 2 === 1;
}

/** Split a row line into its time and fields; null when the line is not a row. */
function rowOf(line: string): { hour: number; minute: number; sender: string | null; text: string } | null {
  const tab = line.indexOf('\t');
  if (tab < 0) return null;
  const time = parseLineTime(line.slice(0, tab).trim());
  if (time === null) return null;
  const rest = line.slice(tab + 1);
  const tab2 = rest.indexOf('\t');
  if (tab2 < 0) return { ...time, sender: null, text: rest };
  return { ...time, sender: rest.slice(0, tab2), text: rest.slice(tab2 + 1) };
}

/** How much a text looks like a LINE export: `header` when it opens with the "[LINE]" line,
 *  and the number of TAB-separated rows that sit under a date line (pasted text without the
 *  header still has those). */
export function lineEvidence(lines: readonly string[]): { header: boolean; rows: number } {
  let header = false;
  let rows = 0;
  let underDate = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] as string;
    if (i < 5 && line.startsWith('[LINE]')) header = true;
    if (line.includes('\t')) {
      if (underDate && rowOf(line) !== null) rows++;
    } else if (!underDate && parseLineDate(line) !== null) {
      underDate = true;
    }
  }
  return { header, rows };
}

/** Is this text a LINE export, given how many WhatsApp message lines it has? The "[LINE]"
 *  header settles it (unless no row follows and WhatsApp lines do). Without one, whichever format explains more lines wins, so a WhatsApp
 *  chat that quotes a LINE row stays WhatsApp and a LINE chat that quotes a WhatsApp line
 *  stays LINE. */
export function looksLikeLine(lines: readonly string[], whatsAppLines = 0): boolean {
  const { header, rows } = lineEvidence(lines);
  if (header) return rows > 0 || whatsAppLines === 0;
  return rows > whatsAppLines;
}
