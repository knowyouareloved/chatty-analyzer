// WhatsApp exports from a phone that writes the year first, as phones set to Japanese do.
//
// AN ADDITION to the Python reference, which cannot read these at all, and NOT YET CHECKED
// against a real export: written from what is known of the format, with synthetic fixtures. When
// a real export disagrees, the real export is right.
//
//   iPhone:  [2024/01/13 10:00:00] 名前: text       also [2024/01/13 午前10:00:00]
//   Android: 2024/01/13 10:00 - 名前: text          also 2024/01/13, 10:00 - 名前: text
//
// Dates with - or . instead of / (Swedish, Lithuanian and others write 2024-01-13) are read the
// same way. These lines only count when they outnumber the usual ones, so a chat that quotes
// one is read exactly as before.
import type { Kind, Message } from './model';
import { pyStrip } from './py';
import { wallTime, type WallTime } from './time';
import { classify, type WhatsAppParse } from './whatsapp';

const STAMP = "(\\d{4})[/.\\-](\\d{1,2})[/.\\-](\\d{1,2}),? (?:(午前|午後|[AaPp]\\.?[Mm]\\.?) ?)?(\\d{1,2}):(\\d{2})(?::(\\d{2}))?(?:[ \\u202f\\u00a0]?([AaPp]\\.?[Mm]\\.?))?";
const IOS = new RegExp(`^[\\u200e\\u200f]?\\[${STAMP}\\] ([^:]+): (.*)$`, 's');
const ANDROID = new RegExp(`^[\\u200e\\u200f]?${STAMP} - ([^:]+): (.*)$`, 's');
/** A line with a time but nobody's name: "2024/01/13 10:00 - 暗号化されています". */
const NOTICE = new RegExp(`^[\\u200e\\u200f]?${STAMP} - [^:]*$`, 's');

interface Header { time: WallTime | null; sender: string; text: string; ios: boolean }

function read(line: string): Header | null {
  // Most lines are not headers; the first characters settle it.
  if (!/^[\u200e\u200f]?\[?\d{4}[/.-]/.test(line)) return null;
  const i = IOS.exec(line);
  const m = i ?? ANDROID.exec(line);
  if (m === null) return null;
  let hour = Number(m[5]);
  const half = (m[4] ?? m[8] ?? '').toLowerCase().replaceAll('.', '');
  if (half !== '') hour = hour > 12 ? NaN : (hour % 12) + (half === 'pm' || half === '午後' ? 12 : 0);
  const time = Number.isNaN(hour) ? null : wallTime(Number(m[1]), Number(m[2]), Number(m[3]), hour, Number(m[6]), m[7] === undefined ? 0 : Number(m[7]));
  return { time, sender: pyStrip(m[9] as string), text: m[10] as string, ios: i !== null };
}

/** How many lines start a message in this way. */
export function countYearFirst(lines: readonly string[]): number {
  let n = 0;
  for (const line of lines) if (read(line) !== null) n++;
  return n;
}

/** The kind of a message, by the words WhatsApp writes in English or in Japanese. */
export function classifyJapanese(text: string): Kind {
  const kind = classify(text);
  if (kind !== 'text') return kind;
  const t = text.replace(/[\u200e\u200f]/g, '').trim();
  if (/^<?(?:画像|写真|動画|ビデオ|音声|スタンプ|ステッカー|GIF|ドキュメント|書類|メディア|連絡先(?:カード)?|ファイル)(?:ファイル)?(?:は|が)?(?:含まれていません|省略されました|除外されました)>?$/.test(t) || /^<添付ファイル[:：]/.test(t)) return 'media';
  if (/^(?:不在着信|(?:グループ)?(?:音声|ビデオ)通話|(?:音声|ビデオ)?通話)(?:$|[、。\s（(]|に応答|の不在)/.test(t)) return 'call';
  if (/^(?:このメッセージは削除されました|(?:あなたが)?このメッセージを削除しました|メッセージを削除しました)。?$/.test(t)) return 'deleted';
  if (t.includes('エンドツーエンド') && t.includes('暗号化')) return 'system';
  return 'text';
}

/** "12分" in a call row, as the "12 min" the call minutes are counted from. */
const callText = (text: string): string => text.replace(/(\d+)\s*時間/g, '$1 hr ').replace(/(\d+)\s*分/g, '$1 min');

export function parseYearFirstLines(lines: readonly string[]): WhatsAppParse {
  const open: { time: WallTime; sender: string; parts: string[] }[] = [];
  let unparsed = 0;
  let ios = 0;
  let notice = false;
  for (const line of lines) {
    const h = read(line);
    if (h === null) {
      if (NOTICE.test(line)) {
        notice = true; // nobody wrote it; what follows it is not part of the message before
        continue;
      }
      const last = open[open.length - 1];
      if (last !== undefined && !notice) last.parts.push(line);
      else if (line.trim() !== '') unparsed++;
      continue;
    }
    if (h.time === null) {
      unparsed++;
      continue;
    }
    notice = false;
    if (h.ios) ios++;
    open.push({ time: h.time, sender: h.sender, parts: [h.text] });
  }
  const messages: Message[] = [];
  for (const m of open) {
    const text = m.parts.join('\n');
    const kind = classifyJapanese(text);
    if (kind === 'system') continue;
    messages.push({ ts: m.time.ts, iso: m.time.iso, sender: m.sender, text: kind === 'call' ? callText(text) : text, kind });
  }
  return { messages, source: ios * 2 > open.length ? 'whatsapp-ios' : 'whatsapp-android', linesUnparsed: unparsed };
}
