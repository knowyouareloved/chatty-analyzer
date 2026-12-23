// mergeChats: a newer export of a chat that is already stored, put together with it.
//
// Nothing stored is ever lost: an export can be shorter than the one before (a new phone, a
// cleared chat), and what is missing from the newer one stays. A message counts as the same when
// it has the same writer, the same words and the same minute, and as often as it is there: "ok"
// sent twice in a minute stays two. What the writer changed since is taken over: a deleted
// message is deleted here too, one that WhatsApp marks as edited is shown as it is now.
//
// The words of a photo, a call or a deleted message are the app's, not the writer's: they depend on
// the phone, its language, and on whether the export was made with or without media. Such lines are
// compared by what they stand for ("essence"), or every photo would be there twice.
//
// The clock. Exports carry the wall clock of the phone that wrote them, so after moving to
// another time zone every old message is some hours off. The messages both exports hold with the
// same, not too common words show by how much, and the newer export is read on the stored
// chat's clock. Without this the whole chat would be there twice.
import type { Message } from './model';

export interface MergeResult {
  /** All messages, in order of time. */
  messages: Message[];
  /** Messages the stored chat did not have. */
  added: number;
  /** Messages of the newer export that were there already. */
  already: number;
  /** Of those, the ones that were edited or deleted since. */
  changed: number;
  /** Hours and minutes the newer export's clock was ahead of the stored one, in minutes (the one
   *  most messages have). 0 almost always. */
  clockShift: number;
  /** The stored chat had been read with day and month the wrong way round, and the newer export
   *  shows it: all its dates were put right. */
  datesTurned?: true;
}

const MINUTE = 60_000;
const minuteOf = (ts: number): number => Math.floor(ts / MINUTE);
const isoOf = (ts: number): string => new Date(ts).toISOString().slice(0, 19);

/** The fewest messages that must agree on a shift before it is believed. */
const ANCHORS = 5;
/** A shift is a time zone: a multiple of a quarter of an hour, less than 27 hours. */
const isZone = (ms: number): boolean => ms % (15 * MINUTE) === 0 && Math.abs(ms) < 27 * 60 * MINUTE;

/** WhatsApp marks an edited message. Without a mark, two texts are two messages, however alike:
 *  one message too many is better than one lost. */
const edited = (now: string): boolean => /<(?:this message was edited|se edit[oó] este mensaje|このメッセージは編集されました)>/iu.test(now);

// The lines WhatsApp writes for an attachment, in the three languages, on both kinds of phone.
// (verify: the Spanish and Japanese words were not seen in a real export)
const ATTACHED = new RegExp([
  '<(?:attached|adjunto|archivo adjunto|添付ファイル)[:：][^>\\n]*>',
  '[^\\n<>]{1,120}\\.\\p{L}[\\p{L}\\d]{1,4} \\((?:file attached|archivo adjunto|添付ファイル|ファイル添付)\\)',
  '<(?:media omitted|multimedia omitido|archivo omitido|メディア(?:は含まれていません|は?省略されました|なし))>',
  '(?:[^\\n]{1,120} [•·] ?\\d+ (?:pages?|páginas?|ページ) ?)?(?:image|video|audio|sticker|gif|document|contact card) omitted',
  '(?:[^\\n]{1,120} [•·] ?\\d+ (?:pages?|páginas?|ページ) ?)?(?:imagen|video|vídeo|audio|sticker|gif|documento|tarjeta de contacto) omitid[oa]',
  '(?:画像|写真|動画|ビデオ|音声|スタンプ|ステッカー|gif|ドキュメント|書類|連絡先(?:カード)?)(?:は|が)?(?:含まれていません|省略されました|除外されました)',
].join('|'), 'iu');
const MAY_BE_THE_APPS = /omit|attach|adjunt|delet|elimin|llamada|call|含まれて|省略|除外|添付|削除|通話|不在着信|[\u200e\u200f\u202a-\u202e\u2066-\u2069]|^\s|\s$/iu;
const GONE = /^(?:this message was deleted|you deleted this message|(?:se elimin[oó]|eliminaste) este mensaje|(?:このメッセージは削除されました|(?:あなたが)?(?:この)?メッセージを削除しました))[.。]?$/iu;
const CALL = /^(?:(?:llamada|videollamada)(?: de (?:voz|video|vídeo))?(?: grupal)?(?: perdida)?|(?:不在着信|(?:グループ)?(?:音声|ビデオ)?通話))[.。]?(?=$|\s*[,、(（•·\n])/iu;

/** Nobody writes a longer text under a photo, and looking for the photo's line in it costs. */
const LONG_CAPTION = 4000;

/** What a message is, for the comparison of two exports: its words, or what the app's own line
 *  stands for. */
function essence(m: Message): string {
  if (m.kind === 'deleted') return '\u0001deleted';
  if (m.kind === 'call') return '\u0001call';
  if (m.kind === 'text' && !MAY_BE_THE_APPS.test(m.text)) return m.text;
  const text = m.text.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim();
  if (GONE.test(text)) return '\u0001deleted';
  if (CALL.test(text)) return '\u0001call';
  if (text.length > LONG_CAPTION || !ATTACHED.test(text)) return m.kind === 'media' ? `\u0001media ${text}` : text;
  return `\u0001media ${text.replace(ATTACHED, '').trim()}`; // and the words sent with it
}

/** How much two texts share: the length of what they begin with and of what they end with. */
function alike(a: string, b: string): number {
  const now = b.replace(/\s*<[^<>]*>\s*$/u, '');
  const most = Math.min(a.length, now.length);
  let head = 0;
  while (head < most && a[head] === now[head]) head++;
  let tail = 0;
  while (tail < most - head && a[a.length - 1 - tail] === now[now.length - 1 - tail]) tail++;
  return head + tail;
}

/** For every message of the newer export, how far its clock is ahead of the stored one; and, for
 *  one that stands between two shifts, the other of them. */
function shifts(stored: readonly Message[], newer: readonly Message[]): { each: Float64Array; other: Float64Array; most: number } {
  const each = new Float64Array(newer.length);
  const other = new Float64Array(newer.length);
  // Words said once in each export are the anchors. A shift can change along the chat, because
  // the two zones change to summer time on different days.
  const key = (m: Message): string => `${m.sender}\u0000${m.text}`;
  const once = (list: readonly Message[]): Map<string, number> => {
    const at = new Map<string, number>();
    list.forEach((m, i) => {
      if (m.kind !== 'text' || m.text.length < 6) return;
      const k = key(m);
      at.set(k, at.has(k) ? -1 : i);
    });
    return at;
  };
  const old = once(stored);
  const found: { i: number; by: number }[] = [];
  const votes = new Map<number, number>();
  for (const [k, i] of once(newer)) {
    const j = old.get(k);
    if (i < 0 || j === undefined || j < 0) continue;
    // Seconds can be missing in one of the two.
    const by = Math.round(((newer[i] as Message).ts - (stored[j] as Message).ts) / MINUTE) * MINUTE;
    if (!isZone(by)) continue;
    found.push({ i, by });
    votes.set(by, (votes.get(by) ?? 0) + 1);
  }
  const believed = new Set([...votes].filter(([, n]) => n >= ANCHORS).map(([by]) => by));
  // An hour beside a shift that is believed is summer time in one of the two places.
  const sure = [...believed];
  for (const [by, n] of votes) if (n >= 2 && sure.some((b) => Math.abs(b - by) === 60 * MINUTE)) believed.add(by);
  const most = [...votes].filter(([by]) => believed.has(by)).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
  if (believed.size === 0 || (believed.size === 1 && most === 0)) return { each, other, most: 0 };
  const anchors = found.filter((f) => believed.has(f.by)).sort((a, b) => a.i - b.i);
  // Each message takes the shift of the nearest anchor before it, or the first one.
  let a = 0;
  let now = (anchors[0] as { by: number }).by;
  for (let i = 0; i < newer.length; i++) {
    while (a < anchors.length && (anchors[a] as { i: number }).i <= i) now = (anchors[a++] as { by: number }).by;
    each[i] = now;
    other[i] = (anchors[a] as { by: number } | undefined)?.by ?? now;
  }
  return { each, other, most };
}

/** The stored messages with day and month the other way round, or null when that cannot have
 *  been mixed up: one day after the twelfth proves the order. */
function turned(stored: readonly Message[]): Message[] | null {
  const out: Message[] = [];
  let different = false;
  for (const m of stored) {
    const [day, month] = [m.iso.slice(8, 10), m.iso.slice(5, 7)];
    if (day > '12') return null;
    if (day !== month) different = true;
    const iso = `${m.iso.slice(0, 5)}${day}-${month}${m.iso.slice(10)}`;
    out.push({ ...m, iso, ts: m.ts - Date.parse(`${m.iso}Z`) + Date.parse(`${iso}Z`) });
  }
  return different ? out.sort((a, b) => a.ts - b.ts) : null;
}

/** Put a newer export of the same chat together with the stored messages. Neither list is
 *  changed. The names have to be the same: that is for the caller to have checked. */
export function mergeChats(stored: readonly Message[], newer: readonly Message[]): MergeResult {
  const plain = join(stored, newer);
  // A short first export (03/04, 05/04) does not show whether the day or the month comes first.
  // Somebody said which, and a later export can prove them wrong: then hardly a message is found
  // again until the stored dates are turned round.
  const half = Math.min(stored.length, newer.length) / 2;
  if (plain.already >= half) return plain;
  const other = turned(stored);
  const right = other === null ? plain : join(other, newer);
  if (right.already > plain.already && right.already >= half) return { ...right, datesTurned: true };
  // A short chat, or one of short messages, has no anchors: then the shift that brings most
  // messages together, if it brings at least half of those from the time both exports cover.
  const by = plain.clockShift === 0 ? likelyShift(stored, newer) : 0;
  if (by === 0) return plain;
  const moved = join(stored, newer, by);
  const [first, end] = [stored[0]?.ts ?? 0, stored[stored.length - 1]?.ts ?? 0];
  const shared = newer.filter((m) => m.ts - by >= first && m.ts - by <= end).length;
  return moved.already > plain.already && moved.already >= Math.max(FEW, shared / 2) ? moved : plain;
}

/** Messages that have to come together before a shift without anchors is believed. */
const FEW = 3;
/** How much of each list is looked at for it: the two overlap where the older one ends. */
const LOOK = 300;

function likelyShift(stored: readonly Message[], newer: readonly Message[]): number {
  const from = stored.slice(-LOOK);
  const start = (from[0]?.ts ?? 0) - 27 * 60 * MINUTE;
  const at = new Map<string, number[]>();
  for (const m of newer) {
    if (m.ts < start) continue;
    const k = `${m.sender}\u0000${essence(m)}`;
    const list = at.get(k);
    if (list === undefined) at.set(k, [m.ts]);
    else if (list.length < LOOK) list.push(m.ts);
  }
  const votes = new Map<number, number>();
  for (const m of from) {
    const seen = new Set<number>();
    for (const ts of at.get(`${m.sender}\u0000${essence(m)}`) ?? []) {
      const by = (minuteOf(ts) - minuteOf(m.ts)) * MINUTE;
      if (isZone(by) && !seen.has(by)) votes.set(by, (votes.get(by) ?? 0) + 1), seen.add(by);
    }
  }
  return [...votes].sort((a, b) => b[1] - a[1] || Math.abs(a[0]) - Math.abs(b[0]))[0]?.[0] ?? 0;
}

function join(stored: readonly Message[], newer: readonly Message[], by?: number): MergeResult {
  const { each, other, most } = by === undefined ? shifts(stored, newer) : { each: new Float64Array(newer.length).fill(by), other: new Float64Array(newer.length).fill(by), most: by };
  const is = stored.map(essence);
  const place = (m: Message, ts: number): string => `${minuteOf(ts)}\u0000${m.sender}`;
  const waiting = new Map<string, number[]>(); // stored messages by minute and writer, in order
  stored.forEach((m, i) => {
    const k = place(m, m.ts);
    const list = waiting.get(k);
    if (list === undefined) waiting.set(k, [i]);
    else list.push(i);
  });

  const out: Message[] = [...stored];
  let already = 0;
  let changed = 0;
  const left: { m: Message; ts: number; k: string }[] = [];
  // The same words first, so that an edited message can only stand for one that has no equal.
  newer.forEach((m, i) => {
    const ts = m.ts - (each[i] as number);
    const k = place(m, ts);
    const what = essence(m);
    const take = (key: string): boolean => {
      const list = waiting.get(key);
      const at = list?.findIndex((j) => is[j] === what) ?? -1;
      if (list === undefined || at < 0) return false;
      list.splice(at, 1);
      already++;
      return true;
    };
    if (take(k)) return;
    // Where the shift changes, nobody knows whether this message is before or after the change.
    if (other[i] !== each[i] && take(place(m, m.ts - (other[i] as number)))) return;
    // And in another time zone, an hour beside is summer time that too few anchors showed.
    if (most !== 0 && [60, -60].some((by) => take(place(m, ts + by * MINUTE)))) return;
    left.push({ m, ts, k });
  });
  const added: Message[] = [];
  const gone = '\u0001deleted';
  // Edits before deletions: an edit still resembles what it was, a deletion resembles nothing.
  for (const { m, ts, k } of [...left.filter((x) => essence(x.m) !== gone), ...left.filter((x) => essence(x.m) === gone)]) {
    const list = waiting.get(k);
    const deleted = essence(m) === gone;
    // A stored message of that minute without its equal can be this one, deleted or edited since.
    // Of several, the most alike; of equals the last, because an export that starts within this
    // minute lacks the first.
    let at = -1;
    let best = -1;
    if (deleted || edited(m.text)) list?.forEach((j, n) => {
      const was = stored[j] as Message;
      if (is[j] === gone || !(deleted || was.kind === m.kind)) return;
      const like = deleted ? 0 : alike(was.text, m.text);
      if (like >= best) (at = n), (best = like);
    });
    if (list !== undefined && at >= 0) {
      const j = list.splice(at, 1)[0] as number;
      const was = stored[j] as Message;
      out[j] = { ...was, text: m.text, kind: m.kind };
      already++;
      changed++;
      continue;
    }
    added.push(each.length > 0 && ts !== m.ts ? { ...m, ts, iso: isoOf(ts) } : m);
  }
  // Both lists are in their own order; put the new ones where their time says, after stored
  // messages of the same moment.
  const messages: Message[] = [];
  const fresh = [...added].sort((a, b) => a.ts - b.ts); // stable: equal times keep their order
  let j = 0;
  for (const m of out) {
    while (j < fresh.length && (fresh[j] as Message).ts < m.ts) messages.push(fresh[j++] as Message);
    messages.push(m);
  }
  while (j < fresh.length) messages.push(fresh[j++] as Message);
  return { messages, added: added.length, already, changed, clockShift: most / MINUTE };
}
