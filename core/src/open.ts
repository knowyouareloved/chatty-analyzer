// openExport: any file the app can be given, opened. One chat inside: it comes back read. Several
// (Instagram and Telegram put all of them in one file): the list comes back, and the caller asks
// again with the one that was picked. Runs on the device, like everything here.
import { unzipSync } from 'fflate';
import { deviceWallClock, isInstagram, readInstagram, readTelegram, telegramChats, type JsonChat, type ToWallClock } from './json-chat';
import type { ChatSource, ParseResult } from './model';
import { parseChat } from './parse';
import { decodeUtf8, ExportError, isResourceFork, isZip, readExport, type ReadOptions } from './read';

/** One chat inside a file. */
export interface ChatEntry {
  /** Give this back as `pick`. Stable for the same file. */
  id: string;
  name: string;
  /** Everybody the file names in this chat, whether they wrote or not. */
  people: string[];
  /** How many different people wrote in what was counted. Under two there is no talk to read. */
  wrote: number;
  messages: number;
  /** True when the chat is so long that only its newest part was counted for this list. */
  more: boolean;
  /** Time of the last message, wall clock; '' for an empty chat. */
  lastIso: string;
  source: ChatSource;
}

export interface OpenOptions extends ReadOptions {
  dateOrder?: 'dmy' | 'mdy';
  /** The id of the chat to read, from the list of an earlier call. */
  pick?: string;
  /** How a moment becomes a wall-clock time (Instagram). Default: this device's time zone. */
  wallClock?: ToWallClock;
}

export interface OpenedExport {
  /** The chats in the file, the latest first. One entry for a WhatsApp or LINE file. Empty when
   *  the file opened and holds no chat. */
  chats: ChatEntry[];
  /** The chat that was picked, or the only one; null when there is a choice to make. */
  parsed: ParseResult | null;
  entryName: string;
  /** The chat text itself, for formats that are text (WhatsApp, LINE). */
  text?: string;
  /** Whose export it is, when that can be told: the one name that is in every chat. */
  owner?: string;
}

const last = <T>(x: readonly T[]): T | undefined => x[x.length - 1];

function parsedOf(c: JsonChat): ParseResult {
  return { messages: c.messages, source: c.source, dateOrder: 'ymd', dateOrderDecided: true, linesRead: c.read, linesUnparsed: c.unread };
}
function entryOf(id: string, c: JsonChat, more = false): ChatEntry {
  return { id, name: c.name, people: c.people, wrote: new Set(c.messages.map((m) => m.sender)).size, messages: c.messages.length, more, lastIso: last(c.messages)?.iso ?? '', source: c.source };
}

function ownerOf(chats: readonly ChatEntry[]): { owner?: string } {
  const some = chats.filter((c) => c.people.length > 1);
  if (some.length < 2) return {};
  const inAll = (some[0] as ChatEntry).people.filter((p) => some.every((c) => c.people.includes(p)));
  return inAll.length === 1 ? { owner: inAll[0] as string } : {};
}

/** The list, the choice and the one that is read, for a file of JSON chats. */
function choose(all: readonly { entry: ChatEntry; read: () => JsonChat }[], entryName: string, pick: string | undefined): OpenedExport {
  const chats = all.map((c) => c.entry).filter((c) => c.messages > 0).sort((a, b) => (a.lastIso < b.lastIso ? 1 : a.lastIso > b.lastIso ? -1 : 0));
  const wanted = pick ?? (chats.length === 1 ? (chats[0] as ChatEntry).id : undefined);
  const one = wanted === undefined ? undefined : all.find((c) => c.entry.id === wanted);
  return { chats, parsed: one === undefined ? null : parsedOf(one.read()), entryName, ...ownerOf(chats) };
}

function json(bytes: Uint8Array): unknown {
  try {
    const text = decodeUtf8(bytes);
    return JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text) as unknown;
  } catch {
    return undefined; // half a file, or something else that begins with a brace
  }
}

/** A JSON file that is one Instagram chat, or a Telegram result with one or many. Null when it
 *  is JSON of something else, or not JSON. */
function fromJson(value: unknown, entryName: string, opts: OpenOptions): OpenedExport | null {
  if (isInstagram(value)) {
    const c = readInstagram([value], opts.wallClock ?? deviceWallClock);
    return choose([{ entry: entryOf('ig:0', c), read: () => c }], entryName, opts.pick);
  }
  const list = telegramChats(value);
  if (list.length === 0) return null;
  // "Saved messages" is a notebook, not a talk.
  const talks = list.filter((c) => c.type !== 'saved_messages').map((raw, i) => {
    const c = readTelegram(raw);
    return { entry: entryOf(`tg:${typeof raw.id === 'number' || typeof raw.id === 'string' ? raw.id : `n${i}`}`, c), read: () => c };
  });
  return choose(talks, entryName, opts.pick);
}

// ---- A zip ------------------------------------------------------------------------------------

const IG_FILE = /(?:^|\/)messages\/[^/]+\/([^/]+)\/message_(\d+)\.(json|html)$/;
const TG_FILE = /(?:^|\/)result\.json$/;
const TG_HTML = /(?:^|\/)messages\d*\.html$/;

interface Listed { name: string; size: number }

function listZip(bytes: Uint8Array, fileName: string): Listed[] {
  const out: Listed[] = [];
  try {
    unzipSync(bytes, { filter: (e) => { if (!isResourceFork(e.name)) out.push({ name: e.name, size: e.originalSize }); return false; } });
  } catch {
    throw new ExportError('zip-unreadable', `${fileName} could not be opened as a zip.`);
  }
  return out;
}
function unpack(bytes: Uint8Array, fileName: string, wanted: ReadonlySet<string>): Record<string, Uint8Array> {
  try {
    return unzipSync(bytes, { filter: (e) => wanted.has(e.name) });
  } catch {
    throw new ExportError('zip-unreadable', `${fileName} could not be opened as a zip.`);
  }
}

function instagramZip(bytes: Uint8Array, fileName: string, files: readonly Listed[], opts: OpenOptions): OpenedExport {
  const limit = opts.maxTextBytes ?? Infinity;
  const wall = opts.wallClock ?? deviceWallClock;
  // One folder is one chat. The whole path up to it is the id: the same name can be under
  // inbox and under message_requests.
  const folders = new Map<string, { file: Listed; n: number }[]>();
  for (const file of files) {
    const m = IG_FILE.exec(file.name);
    if (m === null || m[3] !== 'json') continue;
    const folder = file.name.slice(0, file.name.lastIndexOf('/'));
    folders.set(folder, [...(folders.get(folder) ?? []), { file, n: Number(m[2]) }]);
  }
  const size = (x: readonly { file: Listed }[]): number => x.reduce((s, f) => s + f.file.size, 0);
  const load = (parts: readonly { file: Listed; n: number }[], unpacked: Record<string, Uint8Array>): JsonChat =>
    readInstagram([...parts].sort((a, b) => a.n - b.n).map((p) => { const b = unpacked[p.file.name]; return b === undefined ? undefined : json(b); }), wall);

  if (opts.pick !== undefined) {
    const parts = folders.get(opts.pick);
    if (parts === undefined) return { chats: [], parsed: null, entryName: fileName };
    if (size(parts) > limit) throw new ExportError('too-large', `${opts.pick} holds ${size(parts)} bytes of text; the limit is ${limit}.`);
    const c = load(parts, unpack(bytes, fileName, new Set(parts.map((p) => p.file.name))));
    return { chats: [entryOf(opts.pick, c)], parsed: parsedOf(c), entryName: opts.pick };
  }
  // Everything at once when it fits; otherwise only the newest file of every chat, which is
  // enough for the list.
  const all = [...folders.values()].flat();
  const whole = size(all) <= limit;
  const shown = whole ? all : all.filter((p) => p.n === 1);
  if (size(shown) > limit) throw new ExportError('too-large', `${fileName} holds more than ${limit} bytes of text.`);
  const unpacked = unpack(bytes, fileName, new Set(shown.map((p) => p.file.name)));
  const chats = [...folders].map(([id, parts]) => {
    const here = whole ? parts : parts.filter((p) => p.n === 1);
    const c = load(here, unpacked);
    const more = here.length < parts.length;
    return { entry: entryOf(id, c, more), read: () => (more ? load(parts, unpack(bytes, fileName, new Set(parts.map((p) => p.file.name)))) : c) };
  });
  return choose(chats, fileName, undefined);
}

function fromZip(bytes: Uint8Array, fileName: string, opts: OpenOptions): OpenedExport | null {
  const files = listZip(bytes, fileName);
  const instagram = files.filter((f) => IG_FILE.test(f.name));
  if (instagram.some((f) => f.name.endsWith('.json'))) return instagramZip(bytes, fileName, instagram, opts);
  const telegram = files.find((f) => TG_FILE.test(f.name));
  if (telegram !== undefined) {
    if (opts.maxTextBytes !== undefined && telegram.size > opts.maxTextBytes) throw new ExportError('too-large', `${telegram.name} holds ${telegram.size} bytes of text; the limit is ${opts.maxTextBytes}.`);
    const b = unpack(bytes, fileName, new Set([telegram.name]))[telegram.name];
    const opened = b === undefined ? null : fromJson(json(b), telegram.name, opts);
    if (opened !== null) return opened;
  }
  // Both apps offer HTML first. It is not read, and the person should hear why.
  if (!files.some((f) => f.name.endsWith('.txt')) && files.some((f) => IG_FILE.test(f.name) || TG_HTML.test(f.name))) {
    throw new ExportError('needs-json', `${fileName} was exported as HTML; the JSON format is needed.`);
  }
  return null;
}

/** Open a file: a .txt or .zip from WhatsApp or LINE, a .json or .zip from Instagram or Telegram.
 *  Throws ExportError with the codes of readExport, and `needs-json`. */
export function openExport(bytes: Uint8Array, fileName: string, opts: OpenOptions = {}): OpenedExport {
  if (isZip(bytes, fileName)) {
    const opened = fromZip(bytes, fileName, opts);
    if (opened !== null) return opened;
  }
  const { text, entryName } = readExport(bytes, fileName, opts);
  if (/^\ufeff?\s*[{[]/.test(text)) {
    let value: unknown;
    try { value = JSON.parse(text); } catch { value = undefined; }
    const opened = value === undefined ? null : fromJson(value, entryName, opts);
    if (opened !== null) return opened;
  }
  if (/^\ufeff?\s*<(?:!doctype html|html)/i.test(text) && /(?:telegram|instagram|_a6-g|tgme|class="history")/i.test(text.slice(0, 200_000))) {
    throw new ExportError('needs-json', `${entryName} was exported as HTML; the JSON format is needed.`);
  }
  const parsed = parseChat(text, opts.dateOrder === undefined ? {} : { dateOrder: opts.dateOrder });
  if (parsed.messages.length === 0) return { chats: [], parsed, entryName, text };
  const people = [...new Set(parsed.messages.map((m) => m.sender))];
  return { chats: [{ id: 'text', name: people.join(', '), people, wrote: people.length, messages: parsed.messages.length, more: false, lastIso: last(parsed.messages)?.iso ?? '', source: parsed.source }], parsed, entryName, text };
}
