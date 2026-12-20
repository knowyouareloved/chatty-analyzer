// parseChat: text of an export in, messages out.
import type { ParseResult } from './model';
import { voteDateOrder } from './dateorder';
import { splitLines } from './py';
import { matchHeader, parseWhatsAppLines } from './whatsapp';

export interface ParseOptions {
  /** Say how dates read instead of inferring it. Python: `dayfirst=True` is 'dmy'. */
  dateOrder?: 'dmy' | 'mdy';
}

export function parseChat(text: string, opts: ParseOptions = {}): ParseResult {
  // Pasted text can start with a byte-order mark; readExport already drops it for files.
  const lines = splitLines(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);
  const headers = lines.map(matchHeader);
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
