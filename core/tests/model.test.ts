import { describe, expect, it } from 'vitest';
import type { Message, ParseResult } from '../src/index';

describe('message model', () => {
  it('describes a message with wall-clock time twice (ms and ISO text)', () => {
    const m: Message = { ts: Date.UTC(2024, 10, 9, 20, 52, 13), iso: '2024-11-09T20:52:13', sender: 'Ana', text: 'hi', kind: 'text' };
    expect(new Date(m.ts).toISOString().slice(0, 19)).toBe(m.iso);
  });

  it('describes a parse result with its source and date order', () => {
    const r: ParseResult = { messages: [], source: 'whatsapp-ios', dateOrder: 'dmy', dateOrderDecided: false, linesRead: 0, linesUnparsed: 0 };
    expect(r.messages).toEqual([]);
  });
});
