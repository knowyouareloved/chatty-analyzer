import { describe, expect, it } from 'vitest';
import type { Message } from '../core';
import { isoFromTs, messageCount, pack, transferables, unpack } from './compact';

const at = (iso: string) => Date.parse(iso + 'Z');
const msg = (iso: string, sender: string, text: string, kind: Message['kind'] = 'text'): Message => ({
  ts: at(iso),
  iso,
  sender,
  text,
  kind,
});

describe('compact messages', () => {
  const messages = [
    msg('2025-01-10T11:11:00', 'Maya Ortiz', 'why r u ignoring me ❤️'),
    msg('2025-01-10T11:56:00', 'Leo Brandt', 'ya'),
    msg('2025-01-10T23:59:59', 'Maya Ortiz', '<attached: photo>', 'media'),
    msg('2025-12-31T00:00:00', 'Leo Brandt', 'line one\nline two', 'text'),
    msg('2026-02-28T07:05:09', 'Maya Ortiz', 'Missed voice call', 'call'),
    msg('2026-03-01T08:00:00', 'Leo Brandt', '', 'deleted'),
  ];

  it('round-trips every field, including the derived iso', () => {
    expect(unpack(pack(messages))).toEqual(messages);
  });

  it('stores each sender name once', () => {
    const c = pack(messages);
    expect(c.senders).toEqual(['Maya Ortiz', 'Leo Brandt']);
    expect(Array.from(c.sender)).toEqual([0, 1, 0, 1, 0, 1]);
    expect(messageCount(c)).toBe(6);
  });

  it('derives iso from wall-clock ms with no time zone shift', () => {
    expect(isoFromTs(at('2025-03-30T02:30:00'))).toBe('2025-03-30T02:30:00');
  });

  it('handles an empty chat', () => {
    const c = pack([]);
    expect(messageCount(c)).toBe(0);
    expect(unpack(c)).toEqual([]);
  });

  it('lists its three buffers for transfer', () => {
    const c = pack(messages);
    const t = transferables(c);
    expect(t).toHaveLength(3);
    expect(t[0]).toBe(c.ts.buffer);
  });

  it('rejects a kind it does not know', () => {
    expect(() => pack([{ ...messages[0]!, kind: 'sticker' as never }])).toThrow(RangeError);
  });
});
