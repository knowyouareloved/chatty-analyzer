// The message model shared by every parser and every statistic.
//
// There are no time zones anywhere in RUMU: a chat export carries wall-clock times only, so a
// message keeps the wall-clock time twice, as `iso` (what Python's datetime.isoformat() prints)
// and as `ts` (the same wall-clock reading interpreted as UTC, in milliseconds), which is only
// ever used for differences and ordering.

export type Kind = 'text' | 'media' | 'call' | 'deleted' | 'system';

export interface Message {
  /** Wall-clock time as if UTC, in ms. */
  ts: number;
  /** 'YYYY-MM-DDTHH:MM:SS', as Python's isoformat(). */
  iso: string;
  sender: string;
  text: string;
  kind: Kind;
}

export type ChatSource = 'whatsapp-ios' | 'whatsapp-android' | 'line' | 'instagram' | 'telegram';
export type DateOrder = 'dmy' | 'mdy' | 'ymd';

export interface ParseResult {
  /** System messages are removed, as in the Python reference. */
  messages: Message[];
  source: ChatSource;
  dateOrder: DateOrder;
  /** False when nothing in the export proves the order; `dateOrder` is then the default. */
  dateOrderDecided: boolean;
  linesRead: number;
  linesUnparsed: number;
}
