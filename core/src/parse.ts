// parseChat: text of an export in, messages out. WhatsApp (iOS, Android) and LINE. The JSON
// exports of Instagram and Telegram, and zips with several chats, go through openExport.
import type { ParseResult } from './model';
import { voteDateOrder } from './dateorder';
import { looksLikeLine, parseLineLines } from './line';
import { splitLines } from './py';
import { matchHeader, parseWhatsAppLines } from './whatsapp';
import { usualForm } from './whatsapp-forms';
import { countYearFirst, parseYearFirstLines } from './whatsapp-ymd';

export interface ParseOptions {
  /** Say how dates read instead of inferring it. Python: `dayfirst=True` is 'dmy'. */
  dateOrder?: 'dmy' | 'mdy';
}

export function parseChat(text: string, opts: ParseOptions = {}): ParseResult {
  // Pasted text can start with a byte-order mark; readExport already drops it for files.
  let lines = splitLines(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);
  let headers = lines.map(matchHeader);
  let whatsAppLines = 0;
  for (const h of headers) if (h !== null) whatsAppLines++;
  // "10:05 a. m." and "13.01.24": only when the reference would find less than that.
  if (whatsAppLines * 2 < lines.length) {
    const other = usualForm(lines);
    if (other.headers > whatsAppLines) {
      lines = other.lines;
      headers = lines.map(matchHeader);
      whatsAppLines = other.headers;
    }
  }
  if (looksLikeLine(lines, Math.max(whatsAppLines, whatsAppLines === 0 ? countYearFirst(lines) : 0))) {
    const line = parseLineLines(lines, opts.dateOrder);
    return {
      messages: line.messages,
      source: 'line',
      dateOrder: line.dateOrder,
      dateOrderDecided: line.dateOrderDecided,
      linesRead: lines.length,
      linesUnparsed: line.linesUnparsed,
    };
  }
  if (countYearFirst(lines) > whatsAppLines) {
    const parsed = parseYearFirstLines(lines);
    return { messages: parsed.messages, source: parsed.source, dateOrder: 'ymd', dateOrderDecided: true, linesRead: lines.length, linesUnparsed: parsed.linesUnparsed };
  }
  const vote = voteDateOrder(headers);
  const dateOrder = opts.dateOrder ?? vote.order;
  const parsed = parseWhatsAppLines(lines, dateOrder === 'dmy', headers);
  return {
    messages: parsed.messages,
    source: parsed.source,
    dateOrder,
    dateOrderDecided: opts.dateOrder !== undefined || vote.decided,
    linesRead: lines.length,
    linesUnparsed: parsed.linesUnparsed,
  };
}
