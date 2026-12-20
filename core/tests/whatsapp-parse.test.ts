import { describe, expect, it } from 'vitest';
import { splitLines } from '../src/py';
import { parseWhatsAppLines } from '../src/whatsapp';

const parse = (text: string, dayFirst = true) => parseWhatsAppLines(splitLines(text), dayFirst);

describe('parseWhatsAppLines (Python parse.parse)', () => {
  // The first three cases are the reference tests in reference/tests/test_chatty_analyzer.py.
  it('reference: iOS format with a second line', () => {
    const r = parse('[09/11/2024, 20:52:13] Ana: hi\n[09/11/2024, 20:53:01] Ben: hey\nsecond line\n');
    expect(r.messages.map((m) => m.sender)).toEqual(['Ana', 'Ben']);
    expect(r.messages[1]?.text).toBe('hey\nsecond line');
    expect(r.source).toBe('whatsapp-ios');
  });
  it('reference: Android format with PM and media', () => {
    const r = parse('9/11/24, 8:52 PM - Ana: hi\n9/11/24, 8:53 PM - Ben: <Media omitted>\n');
    expect(r.messages[0]?.iso.slice(11, 13)).toBe('20');
    expect(r.messages[1]?.kind).toBe('media');
    expect(r.source).toBe('whatsapp-android');
  });
  it('reference: US month-first', () => {
    const r = parse('[12/31/2024, 10:00:00] Ana: nye\n[01/01/2025, 00:01:00] Ben: hny\n', false);
    expect(r.messages[0]?.iso).toBe('2024-12-31T10:00:00');
  });

  it('keeps blank lines and indentation inside a multi-line message', () => {
    const r = parse('[09/11/2024, 20:52:13] Ana: one\n\n  three\n[09/11/2024, 20:53:00] Ben: ok');
    expect(r.messages[0]?.text).toBe('one\n\n  three');
    expect(r.messages).toHaveLength(2);
  });
  it('drops text before the first message and counts it', () => {
    const r = parse('exported chat\n\n[09/11/2024, 20:52:13] Ana: hi');
    expect(r.messages).toHaveLength(1);
    expect(r.linesUnparsed).toBe(2);
  });
  it('skips a line with an impossible date; its continuation joins the message before', () => {
    const r = parse('[09/11/2024, 20:52:13] Ana: hi\n[31/02/2024, 10:00:00] Ben: never\nstray\n[10/11/2024, 08:00:00] Ben: morning');
    expect(r.messages.map((m) => m.text)).toEqual(['hi\nstray', 'morning']);
    expect(r.linesUnparsed).toBe(1);
  });
  it('removes the encryption notice and classifies after joining lines', () => {
    const r = parse('[10/01/2025, 18:02:11] Maya: \u200eMessages and calls are end-to-end encrypted.\n[10/01/2025, 18:03:00] Leo: hey\n[10/01/2025, 18:04:00] Maya: look\n<attached: 1.jpg>');
    expect(r.messages.map((m) => [m.sender, m.kind])).toEqual([['Leo', 'text'], ['Maya', 'media']]);
  });
  it('strips spaces around the sender name', () => {
    expect(parse('[09/11/2024, 20:52:13]  Ana \u00a0: hi').messages[0]?.sender).toBe('Ana');
  });
  it('parity quirk: an Android system line has no "Name: " and joins the previous message', () => {
    const r = parse('9/11/24, 8:52 PM - Ana: hi\n9/11/24, 8:53 PM - Ana changed the group description\n');
    expect(r.messages).toHaveLength(1);
    expect(r.messages[0]?.text).toBe('hi\n9/11/24, 8:53 PM - Ana changed the group description');
  });
  it('returns nothing for an empty or unrelated text', () => {
    expect(parse('').messages).toEqual([]);
    expect(parse('just\nsome\ntext')).toMatchObject({ messages: [], linesUnparsed: 3 });
  });
});
