// readExport: the bytes of the file the user picked in, the chat text out. Runs on the device;
// nothing here can reach the network.
import { unzipSync } from 'fflate';
export type ExportErrorCode = 'empty' | 'not-text' | 'zip-no-text' | 'zip-unreadable' | 'too-large' | 'needs-json';

/** A problem with the picked file. `code` is stable so the app can show its own words. */
export class ExportError extends Error {
  readonly code: ExportErrorCode;
  constructor(code: ExportErrorCode, message: string) {
    super(message);
    this.name = 'ExportError';
    this.code = code;
  }
}

export interface ExportText {
  text: string;
  /** The file the text came from: the picked file, or the entry inside the zip. */
  entryName: string;
}

export interface ReadOptions {
  /** Largest chat text accepted, in bytes, counted AFTER unzipping. A zip of a few hundred kB
   *  can hold hundreds of MB of text, so a limit on the picked file alone protects nothing.
   *  The zip's own record of the size is checked before anything is unpacked. */
  maxTextBytes?: number;
}

interface Utf8Decoder {
  decode(bytes: Uint8Array): string;
}
// TextDecoder exists in Node, browsers and workers; it is looked up on globalThis so this
// package needs neither the DOM nor the Node type definitions.
const TextDecoderCtor = (globalThis as unknown as { TextDecoder: new (label: string) => Utf8Decoder }).TextDecoder;

/** UTF-8 with U+FFFD for broken bytes (Python `errors="replace"`). A byte-order mark is dropped. */
export function decodeUtf8(bytes: Uint8Array): string {
  return new TextDecoderCtor('utf-8').decode(bytes);
}

function looksBinary(bytes: Uint8Array): boolean {
  const n = Math.min(bytes.length, 8192);
  for (let i = 0; i < n; i++) if (bytes[i] === 0) return true;
  return false;
}

function tooLarge(entryName: string, bytes: number, max: number): ExportError {
  return new ExportError('too-large', `${entryName} holds ${bytes} bytes of text; the limit is ${max}.`);
}

function textFrom(bytes: Uint8Array, entryName: string, opts: ReadOptions): ExportText {
  if (opts.maxTextBytes !== undefined && bytes.length > opts.maxTextBytes) throw tooLarge(entryName, bytes.length, opts.maxTextBytes);
  if (bytes.length === 0) throw new ExportError('empty', `${entryName} is empty.`);
  if (looksBinary(bytes)) throw new ExportError('not-text', `${entryName} is not a text file.`);
  return { text: decodeUtf8(bytes), entryName };
}

export function isZip(bytes: Uint8Array, fileName: string): boolean {
  if (fileName.toLowerCase().endsWith('.zip')) return true;
  // "PK\x03\x04": a zip that was renamed, or picked from a place that hides the extension.
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

/** macOS adds a hidden "__MACOSX/._name" twin for each file when it makes a zip. It ends in
 *  .txt too, but it is binary metadata, never the chat. */
export function isResourceFork(name: string): boolean {
  return name.startsWith('__MACOSX/') || (name.split('/').pop() as string).startsWith('._');
}

/** The first entry whose name ends in ".txt", in the order the zip lists them (Python:
 *  `next(n for n in z.namelist() if n.endswith(".txt"))`). Only that entry is unpacked. */
function firstTextEntry(bytes: Uint8Array, fileName: string, opts: ReadOptions): ExportText {
  let chosen: string | undefined;
  let unpackedSize = 0;
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, {
      filter: (entry) => {
        if (chosen !== undefined || !entry.name.endsWith('.txt') || isResourceFork(entry.name)) return false;
        chosen = entry.name;
        unpackedSize = entry.originalSize;
        // Too large: say no here, before fflate allocates and inflates it.
        return opts.maxTextBytes === undefined || unpackedSize <= opts.maxTextBytes;
      },
    });
  } catch {
    throw new ExportError('zip-unreadable', `${fileName} could not be opened as a zip.`);
  }
  if (chosen === undefined) throw new ExportError('zip-no-text', `${fileName} has no .txt file inside.`);
  const entry = files[chosen];
  if (entry === undefined) throw tooLarge(chosen, unpackedSize, opts.maxTextBytes ?? unpackedSize);
  return textFrom(entry, chosen, opts);
}

/** Read a chat export: a .txt as UTF-8 text, or the first .txt inside a .zip. */
export function readExport(bytes: Uint8Array, fileName: string, opts: ReadOptions = {}): ExportText {
  if (isZip(bytes, fileName)) return firstTextEntry(bytes, fileName, opts);
  return textFrom(bytes, fileName, opts);
}
