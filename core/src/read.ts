// readExport: the bytes of the file the user picked in, the chat text out. Runs on the device;
// nothing here can reach the network.
export type ExportErrorCode = 'empty' | 'not-text' | 'zip-no-text' | 'zip-unreadable';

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

function textFrom(bytes: Uint8Array, entryName: string): ExportText {
  if (bytes.length === 0) throw new ExportError('empty', `${entryName} is empty.`);
  if (looksBinary(bytes)) throw new ExportError('not-text', `${entryName} is not a text file.`);
  return { text: decodeUtf8(bytes), entryName };
}

/** Read a chat export: a .txt as UTF-8 text. */
export function readExport(bytes: Uint8Array, fileName: string): ExportText {
  return textFrom(bytes, fileName);
}
