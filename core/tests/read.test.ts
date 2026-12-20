import { describe, expect, it } from 'vitest';
import { ExportError, parseChat, readExport } from '../src/index';

const utf8 = (s: string): Uint8Array => new TextEncoder().encode(s);
const codeOf = (fn: () => unknown): string => {
  try {
    fn();
  } catch (e) {
    if (e instanceof ExportError) return e.code;
    throw e;
  }
  return 'no error';
};

describe('readExport: .txt', () => {
  it('reads UTF-8 text and names the file', () => {
    const r = readExport(utf8('[09/11/2024, 20:52:13] Ana: hola ñ 😀\n'), '_chat.txt');
    expect(r).toEqual({ text: '[09/11/2024, 20:52:13] Ana: hola ñ 😀\n', entryName: '_chat.txt' });
  });
  it('replaces broken bytes with U+FFFD instead of failing (Python errors="replace")', () => {
    const bytes = new Uint8Array([...utf8('[09/11/2024, 20:52:13] Ana: a'), 0xff, ...utf8('b\n')]);
    expect(readExport(bytes, 'chat.txt').text).toBe('[09/11/2024, 20:52:13] Ana: a\ufffdb\n');
  });
  it('says so when the file is empty', () => {
    expect(codeOf(() => readExport(new Uint8Array(0), 'chat.txt'))).toBe('empty');
  });
  it('says so when the file is not text', () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]);
    expect(codeOf(() => readExport(png, 'photo.png'))).toBe('not-text');
    const utf16 = new Uint8Array([0xff, 0xfe, 0x5b, 0x00, 0x30, 0x00]);
    expect(codeOf(() => readExport(utf16, 'chat.txt'))).toBe('not-text');
  });
});

describe('divergence: a byte-order mark at the start of the file', () => {
  const body = '[09/11/2024, 20:52:13] Ana: hi\n[09/11/2024, 20:53:01] Ben: hey\n';
  const withBom = new Uint8Array([0xef, 0xbb, 0xbf, ...utf8(body)]);

  it('Python keeps the mark, the first line no longer matches and the first message is lost', () => {
    // Checked with the frozen reference: parse.parse() on these bytes returns [('Ben', 'hey')].
    const asPythonSeesIt = '\ufeff' + body;
    const firstLine = asPythonSeesIt.split('\n')[0] as string;
    expect(/^\u200e?\[\d/.test(firstLine)).toBe(false);
  });
  it('RUMU drops the mark and keeps both messages', () => {
    const { text } = readExport(withBom, 'chat.txt');
    expect(text).toBe(body);
    expect(parseChat(text).messages.map((m) => m.sender)).toEqual(['Ana', 'Ben']);
  });
});

import { zipSync } from 'fflate';

describe('readExport: .zip', () => {
  const chat = '[09/11/2024, 20:52:13] Ana: hi\n[09/11/2024, 20:53:01] Ben: hey\n';

  it('reads the .txt inside a WhatsApp zip', () => {
    const zip = zipSync({ 'WhatsApp Chat with Ben.txt': utf8(chat) });
    expect(readExport(zip, 'WhatsApp Chat with Ben.zip')).toEqual({ text: chat, entryName: 'WhatsApp Chat with Ben.txt' });
  });
  it('takes the first .txt in the order the zip lists its entries, like Python', () => {
    const zip = zipSync({ 'photo.jpg': new Uint8Array([1, 2, 3]), 'b.txt': utf8('first'), 'a.txt': utf8('second') });
    expect(readExport(zip, 'export.zip')).toEqual({ text: 'first', entryName: 'b.txt' });
  });
  it('reads an entry stored without compression and one in a folder', () => {
    const zip = zipSync({ 'chat/_chat.txt': [utf8(chat), { level: 0 }] });
    expect(readExport(zip, 'x.zip').entryName).toBe('chat/_chat.txt');
  });
  it('recognises a zip by its first bytes when the name does not say so', () => {
    const zip = zipSync({ '_chat.txt': utf8(chat) });
    expect(readExport(zip, 'export').text).toBe(chat);
    expect(readExport(zip, 'EXPORT.ZIP').text).toBe(chat);
  });
  it('says so when the zip has no .txt', () => {
    const zip = zipSync({ 'photo.jpg': new Uint8Array([1, 2, 3]), 'notes.TXT': utf8('upper case is not matched by Python either') });
    expect(codeOf(() => readExport(zip, 'export.zip'))).toBe('zip-no-text');
  });
  it('says so when the zip is damaged or is not a zip at all', () => {
    const zip = zipSync({ '_chat.txt': utf8(chat) });
    expect(codeOf(() => readExport(zip.slice(0, 20), 'export.zip'))).toBe('zip-unreadable');
    expect(codeOf(() => readExport(utf8('hello'), 'export.zip'))).toBe('zip-unreadable');
  });
  it('says so when the .txt inside is empty or binary', () => {
    expect(codeOf(() => readExport(zipSync({ '_chat.txt': new Uint8Array(0) }), 'e.zip'))).toBe('empty');
    expect(codeOf(() => readExport(zipSync({ '_chat.txt': new Uint8Array([0, 1, 2]) }), 'e.zip'))).toBe('not-text');
  });
  it('unpacks only the chosen entry', () => {
    const big = new Uint8Array(200_000).fill(65);
    const zip = zipSync({ 'video.mp4': big, '_chat.txt': utf8(chat) });
    expect(readExport(zip, 'e.zip').text).toBe(chat);
  });
});

describe('readExport: a zip that unpacks to far more than it weighs', () => {
  // Found in review: an 890 kB zip holding a 400 MB .txt went straight past the app's 64 MB
  // limit, which only looked at the size of the file that was picked.
  const line = '[09/11/2024, 20:52:13] Ana: ' + 'a'.repeat(995) + '\n';
  const bomb = zipSync({ '_chat.txt': utf8(line.repeat(2000)) }); // 2 MB of text in a few kB

  it('refuses an entry larger than the limit without unpacking it', () => {
    expect(bomb.length).toBeLessThan(50_000);
    expect(codeOf(() => readExport(bomb, 'e.zip', { maxTextBytes: 1_000_000 }))).toBe('too-large');
  });
  it('reads the same zip when the limit allows it, and when no limit is given', () => {
    expect(readExport(bomb, 'e.zip', { maxTextBytes: 4_000_000 }).text.length).toBe(2_048_000);
    expect(readExport(bomb, 'e.zip').text.length).toBe(2_048_000);
  });
  it('applies the same limit to a plain .txt', () => {
    expect(codeOf(() => readExport(utf8(line.repeat(2000)), 'chat.txt', { maxTextBytes: 1_000_000 }))).toBe('too-large');
  });
});

describe('divergence: a zip made on a Mac lists a hidden "._chat.txt" twin', () => {
  const chat = '[09/11/2024, 20:52:13] Ana: hi\n[09/11/2024, 20:53:01] Ben: hey\n';
  const zip = zipSync({ '__MACOSX/._chat.txt': new Uint8Array([0, 5, 22, 7, 0, 2, 0, 0]), 'chat.txt': utf8(chat) });

  it('Python takes the first name ending in .txt, which here is the binary twin', () => {
    const firstTxt = Object.keys({ '__MACOSX/._chat.txt': 0, 'chat.txt': 0 }).find((n) => n.endsWith('.txt'));
    expect(firstTxt).toBe('__MACOSX/._chat.txt');
  });
  it('RUMU skips the twin and reads the chat', () => {
    expect(readExport(zip, 'chat.zip')).toEqual({ text: chat, entryName: 'chat.txt' });
  });
});
