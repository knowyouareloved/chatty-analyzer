// The JSON exports of Instagram ("Download your information") and Telegram (Telegram Desktop,
// "Export chat history").
//
// IMPORTANT, PLEASE READ: both readers were written from what is generally known of the formats.
// NEITHER HAS BEEN CHECKED against a real export. The fixtures in core/tests are synthetic.
// When a real export disagrees with this file, the real export is right.
//
// Instagram, one folder per chat, messages/inbox/<folder>/message_1.json, message_2.json, …:
//   { "participants": [{ "name": "…" }], "title": "…",
//     "messages": [{ "sender_name": "…", "timestamp_ms": 1705140000000, "content": "…",
//                    "photos": […], "share": {…}, "call_duration": 95, "is_unsent": true }] }
//   Newest first. Every text is UTF-8 whose bytes were written as separate characters ("Ã±"
//   for ñ); repairText puts them together. Times are moments, not wall clock: they are shown in
//   the time zone of the device that reads the file.
//
// Telegram, result.json, one chat or, in a full export, { "chats": { "list": [chat, …] } }:
//   { "name": "…", "type": "personal_chat", "id": 1, "messages": [
//     { "type": "message", "date": "2024-01-13T10:00:00", "from": "…", "from_id": "user1",
//       "text": "…" or ["…", { "type": "link", "text": "…" }], "media_type": "sticker", … },
//     { "type": "service", "actor": "…", "actor_id": "user1", "action": "phone_call", "duration_seconds": 95 }] }
//   Oldest first, wall-clock times.
//
// Nothing here throws on a strange value: what cannot be read is left out and counted.
import type { ChatSource, Kind, Message } from './model';
import { decodeUtf8 } from './read';
import { wallTime } from './time';

type Obj = Record<string, unknown>;
const isObject = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && /^\d{1,16}$/.test(v) ? Number(v) : undefined);

/** One chat out of a JSON file, read. */
export interface JsonChat {
  /** The title, or the other names. */
  name: string;
  people: string[];
  messages: Message[];
  source: ChatSource;
  /** Entries that are neither a message nor one of the app's own notes. */
  unread: number;
  read: number;
}

/** A moment as a wall-clock reading (ms as if UTC). Default: the device's own time zone. */
export type ToWallClock = (ms: number) => number;
export const deviceWallClock: ToWallClock = (ms) => {
  const d = new Date(ms);
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds());
};

/** UTF-8 that was written out byte by byte, put together again. A text with any character
 *  above U+00FF, or whose bytes are not valid UTF-8, was not damaged and stays as it is. */
export function repairText(text: string): string {
  if (!/[\u0080-\u00ff]/.test(text) || /[^\u0000-\u00ff]/.test(text)) return text;
  const bytes = Uint8Array.from(text, (c) => c.charCodeAt(0));
  const out = decodeUtf8(bytes);
  return out.includes('\ufffd') ? text : out;
}

const isoOf = (ts: number): string => new Date(ts).toISOString().slice(0, 19);
const MIN_TS = Date.UTC(1990, 0, 1);
const MAX_TS = Date.UTC(2200, 0, 1);
/** The length of a call in the words the call minutes are counted from ("N min"). */
const callText = (seconds: number | undefined): string => (seconds === undefined || seconds <= 0 ? 'Missed call' : `Call, ${Math.max(1, Math.round(seconds / 60))} min`);

// ---- Instagram ------------------------------------------------------------------------------

export function isInstagram(v: unknown): v is Obj {
  return isObject(v) && Array.isArray(v.messages) && Array.isArray(v.participants);
}

// Lines Instagram writes itself in place of a reaction or an attachment, in the languages RUMU
// speaks. (verify: the exact words were not seen in a real export)
const IG_REACTION = /^(?:reacted .{1,16} to (?:your|a|their) message|liked a message|le gust[oó] un mensaje|reaccion[oó] (?:con )?.{1,16} a (?:tu|un|su) mensaje|メッセージに「?いいね.{0,10}しました|.{0,16}リアクションしました)\s*[.。]?\s*$/iu;
// They have to be the whole line, after the name of whoever did it: people write "i missed a call
// from my mom" and "she sent a photo" themselves, and those are messages.
const IG_ATTACHMENT = /^(?:sent an? (?:attachment|photo|video|voice message|reel|post)|envi[oó] un archivo adjunto|(?:添付ファイル|写真|動画)を送信しました)\s*[.。]?$/iu;
const IG_CALL = /^(?:started an? (?:audio|video|voice) (?:call|chat)|(?:audio|video|voice) (?:call|chat) ended|missed (?:(?:an?|your) )?(?:(?:audio|video|voice) )?(?:call|chat)(?: (?:from|with) .{1,60})?|(?:inici[oó]|finaliz[oó]) una? (?:videollamada|llamada|videochat)|(?:通話|ビデオチャット)(?:を開始しました|が終了しました|を開始|が終了))\s*[.。]?$/iu;
/** The line without the name it begins with ("Ana started a video chat", "You missed a call"). */
function withoutName(text: string, names: readonly string[]): string {
  const t = text.trim();
  for (const name of [...names, 'You', 'Tú', 'あなた']) {
    if (name !== '' && t.startsWith(name)) return t.slice(name.length).replace(/^(?:さん)?(?:が|は)|^\s+/u, '');
  }
  return t;
}
const IG_MEDIA = ['photos', 'videos', 'audio_files', 'gifs', 'files', 'sticker', 'share'];

/** One Instagram chat from the parsed files of its folder, in any order. */
export function readInstagram(files: readonly unknown[], wall: ToWallClock = deviceWallClock): JsonChat {
  const people: string[] = [];
  const add = (name: string): void => { if (name !== '' && !people.includes(name)) people.push(name); };
  let title = '';
  let unread = 0;
  let read = 0;
  const found: { ts: number; order: number; m: Message }[] = [];
  let order = 0;
  for (const file of files) {
    if (!isInstagram(file)) continue;
    for (const p of file.participants as unknown[]) if (isObject(p)) add(repairText(str(p.name) ?? '').trim());
    title ||= repairText(str(file.title) ?? '').trim();
    for (const raw of file.messages as unknown[]) {
      read++;
      order--; // newest first in the file: later entries are earlier messages
      if (!isObject(raw)) { unread++; continue; }
      const sender = repairText(str(raw.sender_name) ?? '').trim();
      const at = num(raw.timestamp_ms);
      if (sender === '' || at === undefined || at < MIN_TS || at > MAX_TS) { unread++; continue; }
      const text = repairText(str(raw.content) ?? '');
      const line = text.length > 200 ? text : withoutName(text, [sender, ...people]);
      let kind: Kind = 'text';
      let said = text;
      if (raw.is_unsent === true) { kind = 'deleted'; said = ''; }
      else if (raw.call_duration !== undefined || IG_CALL.test(line)) { kind = 'call'; said = callText(num(raw.call_duration)); }
      else if (IG_REACTION.test(text)) continue; // a reaction is not a message
      else if (IG_ATTACHMENT.test(line) || (text.trim() === '' && IG_MEDIA.some((k) => raw[k] !== undefined))) kind = 'media';
      else if (text.trim() === '') { unread++; continue; }
      const ts = Math.floor(wall(at) / 1000) * 1000;
      add(sender);
      found.push({ ts: at, order, m: { ts, iso: isoOf(ts), sender, text: said, kind } });
    }
  }
  found.sort((a, b) => a.ts - b.ts || a.order - b.order);
  return { name: title || people.join(', '), people, messages: found.map((f) => f.m), source: 'instagram', unread, read };
}

// ---- Telegram -------------------------------------------------------------------------------

export function isTelegramChat(v: unknown): v is Obj {
  return isObject(v) && Array.isArray(v.messages) && !Array.isArray(v.participants) && (v.type !== undefined || v.id !== undefined || v.name !== undefined);
}
/** The chats of a Telegram file: the one it is, or the list of a full export. */
export function telegramChats(v: unknown): Obj[] {
  if (isTelegramChat(v)) return [v];
  if (!isObject(v)) return [];
  const out: Obj[] = [];
  for (const key of ['chats', 'left_chats']) {
    const box = v[key];
    if (isObject(box) && Array.isArray(box.list)) for (const c of box.list as unknown[]) if (isTelegramChat(c)) out.push(c);
  }
  return out;
}

/** A Telegram text: a string, or a list of strings and marked pieces. */
function telegramText(v: unknown): string {
  if (typeof v === 'string') return v;
  if (!Array.isArray(v)) return '';
  return v.map((p) => (typeof p === 'string' ? p : isObject(p) ? (str(p.text) ?? '') : '')).join('');
}

const TG_DATE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})/;
const TG_MEDIA = ['photo', 'file', 'media_type', 'location_information', 'contact_information', 'poll', 'venue', 'place_name'];
const DELETED_ACCOUNT = 'Deleted account';

export function readTelegram(chat: Obj): JsonChat {
  // A person is their id: a display name can change in the middle of a chat, and two people can
  // carry the same one. Everyone is called by the last name seen for them.
  const names = new Map<string, string>();
  const raw: { id: string; ts: number; iso: string; text: string; kind: Kind }[] = [];
  let unread = 0;
  let read = 0;
  for (const m of chat.messages as unknown[]) {
    read++;
    if (!isObject(m)) { unread++; continue; }
    const service = m.type === 'service';
    if (service && m.action !== 'phone_call') continue; // "joined", "pinned a message", …
    const name = (str(service ? m.actor : m.from) ?? '').trim();
    const id = str(service ? m.actor_id : m.from_id) ?? (typeof (service ? m.actor_id : m.from_id) === 'number' ? String(service ? m.actor_id : m.from_id) : `name:${name}`);
    const d = TG_DATE.exec(str(m.date) ?? '');
    const time = d === null ? null : wallTime(Number(d[1]), Number(d[2]), Number(d[3]), Number(d[4]), Number(d[5]), Number(d[6]));
    if (time === null || (name === '' && id === 'name:')) { unread++; continue; }
    if (name !== '' || !names.has(id)) names.set(id, name || DELETED_ACCOUNT);
    if (service) {
      raw.push({ id, ...time, text: callText(m.discard_reason === 'missed' || m.discard_reason === 'busy' ? undefined : num(m.duration_seconds)), kind: 'call' });
      continue;
    }
    const text = telegramText(m.text);
    if (text.trim() !== '') raw.push({ id, ...time, text, kind: 'text' });
    else if (TG_MEDIA.some((k) => m[k] !== undefined)) raw.push({ id, ...time, text: str(m.sticker_emoji) ?? '', kind: 'media' });
    else unread++;
  }
  const taken = new Map<string, string>();
  for (const [id, name] of names) {
    let own = name;
    for (let n = 2; [...taken.values()].includes(own); n++) own = `${name} (${n})`;
    taken.set(id, own);
  }
  const messages = raw.map((m): Message => ({ ts: m.ts, iso: m.iso, sender: taken.get(m.id) as string, text: m.text, kind: m.kind }));
  const people = [...taken.values()];
  return { name: (str(chat.name) ?? '').trim() || people.join(', '), people, messages, source: 'telegram', unread, read };
}
