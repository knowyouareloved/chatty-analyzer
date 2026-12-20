import { describe, expect, it } from 'vitest';
import { parseChat } from '../src/index';

describe('parseChat', () => {
  it('infers day-first from the export', () => {
    const r = parseChat('[01/02/2024, 10:00:00] Ana: a\n[13/02/2024, 10:00:00] Ben: b\n');
    expect(r).toMatchObject({ source: 'whatsapp-ios', dateOrder: 'dmy', dateOrderDecided: true, linesRead: 2, linesUnparsed: 0 });
    expect(r.messages.map((m) => m.iso)).toEqual(['2024-02-01T10:00:00', '2024-02-13T10:00:00']);
  });
  it('infers month-first from the export', () => {
    const r = parseChat('12/31/24, 10:00 PM - Ana: nye\n1/1/25, 12:01 AM - Ben: hny\n');
    expect(r).toMatchObject({ source: 'whatsapp-android', dateOrder: 'mdy', dateOrderDecided: true });
    expect(r.messages.map((m) => m.iso)).toEqual(['2024-12-31T22:00:00', '2025-01-01T00:01:00']);
  });
  it('defaults to day-first, like Python, and says it was not decided', () => {
    const r = parseChat('[01/02/2024, 10:00:00] Ana: a\n[03/04/2024, 10:00:00] Ben: b\n');
    expect(r).toMatchObject({ dateOrder: 'dmy', dateOrderDecided: false });
    expect(r.messages[1]?.iso).toBe('2024-04-03T10:00:00');
  });
  it('takes an explicit order over the vote', () => {
    const r = parseChat('[01/02/2024, 10:00:00] Ana: a\n[03/04/2024, 10:00:00] Ben: b\n', { dateOrder: 'mdy' });
    expect(r).toMatchObject({ dateOrder: 'mdy', dateOrderDecided: true });
    expect(r.messages[1]?.iso).toBe('2024-03-04T10:00:00');
  });
  it('with an explicit order, dates that do not fit are skipped and counted (Python behaviour)', () => {
    const r = parseChat('[01/02/2024, 10:00:00] Ana: a\n[13/02/2024, 10:00:00] Ben: b\n', { dateOrder: 'mdy' });
    expect(r.messages).toHaveLength(1);
    expect(r).toMatchObject({ linesRead: 2, linesUnparsed: 1 });
  });
  it('counts lines read and lines that belong to no message', () => {
    const r = parseChat('header\r\n[01/02/2024, 10:00:00] Ana: a\r\nmore\r\n[40/02/2024, 10:00:00] Ben: b\r\n');
    expect(r).toMatchObject({ linesRead: 4, linesUnparsed: 2 });
    expect(r.messages[0]?.text).toBe('a\nmore');
  });
  it('handles an empty text', () => {
    expect(parseChat('')).toEqual({ messages: [], source: 'whatsapp-ios', dateOrder: 'dmy', dateOrderDecided: false, linesRead: 0, linesUnparsed: 0 });
  });
});

describe('divergence: parseChat on text that starts with a byte-order mark', () => {
  it('keeps the first message (Python would lose it, see read.test.ts)', () => {
    const r = parseChat('\ufeff[09/11/2024, 20:52:13] Ana: hi\n[09/11/2024, 20:53:01] Ben: hey\n');
    expect(r.messages.map((m) => m.sender)).toEqual(['Ana', 'Ben']);
    expect(r.linesUnparsed).toBe(0);
  });
});
