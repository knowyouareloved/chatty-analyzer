// mergeChats: a newer export of a chat that is already stored, put together with it.
//
// Nothing stored is ever lost: an export can be shorter than the one before (a new phone, a
// cleared chat), and what is missing from the newer one stays. A message counts as the same when
// it has the same writer, the same words and the same minute, and as often as it is there: "ok"
// sent twice in a minute stays two. What the writer changed since is taken over: a deleted
// message is deleted here too, one that WhatsApp marks as edited is shown as it is now.
//
// The clock. Exports carry the wall clock of the phone that wrote them, so after moving to
// another time zone every old message is some hours off. The messages both exports hold with the
// same, not too common words show by how much, and the newer export is read on the stored
// chat's clock. Without this the whole chat would be there twice.
import type { Kind, Message } from './model';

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

/** For every message of the newer export, how far its clock is ahead of the stored one. */
function shifts(stored: readonly Message[], newer: readonly Message[]): { each: Float64Array; most: number } {
  const each = new Float64Array(newer.length);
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
  const most = [...votes].filter(([by]) => believed.has(by)).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
  if (believed.size === 0 || (believed.size === 1 && most === 0)) return { each, most: 0 };
  const anchors = found.filter((f) => believed.has(f.by)).sort((a, b) => a.i - b.i);
  // Each message takes the shift of the nearest anchor before it, or the first one.
  let a = 0;
  let now = (anchors[0] as { by: number }).by;
  for (let i = 0; i < newer.length; i++) {
    while (a < anchors.length && (anchors[a] as { i: number }).i <= i) now = (anchors[a++] as { by: number }).by;
    each[i] = now;
  }
  return { each, most };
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
  return right.already > plain.already && right.already >= half ? { ...right, datesTurned: true } : plain;
}

function join(stored: readonly Message[], newer: readonly Message[]): MergeResult {
  const { each, most } = shifts(stored, newer);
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
    const list = waiting.get(k);
    const at = list?.findIndex((j) => (stored[j] as Message).text === m.text && (stored[j] as Message).kind === m.kind) ?? -1;
    if (list === undefined || at < 0) {
      left.push({ m, ts, k });
      return;
    }
    list.splice(at, 1);
    already++;
  });
  const added: Message[] = [];
  const gone = (kind: Kind): boolean => kind === 'deleted';
  for (const { m, ts, k } of left) {
    const list = waiting.get(k);
    // A stored message of that minute without its equal can be this one, deleted or edited since.
    const at = list?.findIndex((j) => {
      const was = stored[j] as Message;
      return !gone(was.kind) && (gone(m.kind) || (was.kind === m.kind && edited(m.text)));
    }) ?? -1;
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
