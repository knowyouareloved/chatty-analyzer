import type { ChatEntry } from '../core';
import type { Progress } from '../engine/client';
import { messageCount } from '../engine/compact';
import { EngineFailure, type ImportInput, type ImportResult, type MergeResult } from '../engine/protocol';
import type { Services } from '../services';
import { ChatMissing, type ChatRecord } from '../storage';
import { SaveFailure, storeRead } from './importChat';

// What happens to a file the user brings, one step after the other. A file can hold one chat or
// all of somebody's chats, and the chat in it can be new or a newer export of one that is
// already here. Each function does one step and says what comes next; the screens ask the
// questions in between (screens/useImporter.tsx). Nothing here touches the DOM.

interface StepOptions {
  onProgress?: (progress: Progress) => void;
  /** Lets the caller abandon the work: nothing is stored after it says true. */
  cancelled?: () => boolean;
}

/** Several chats in one file: the user has to say which. */
export interface Choice {
  input: ImportInput;
  /** The chats between two people, the latest first. */
  chats: ChatEntry[];
  /** Chats that are left out: with more than two people, and those only one person wrote in. */
  groups: number;
  solo: number;
  /** Whose file it is: the one name in every chat, when there is one. */
  owner?: string;
}

/** One chat that was read and is not stored yet. */
export interface Read {
  input: ImportInput;
  /** Which chat of the file it is, when the file holds several. */
  pick?: string;
  result: ImportResult;
}

/** The chat that was read has the same two names as one that is stored. */
export interface Known {
  read: Read;
  /** The stored chat as it was when they were put together. */
  stored: ChatRecord;
  /** The two together. Not stored: that is the user's decision. */
  merged: MergeResult;
}

/** Open what was brought, or one chat of it. Null when it was cancelled. */
export async function openBrought(
  services: Services,
  input: ImportInput,
  options: StepOptions & { pick?: string; owner?: string } = {},
): Promise<{ choose: Choice } | { read: Read } | null> {
  const { pick, owner, onProgress } = options;
  const opened = await services.engine.importChat(input, { onProgress, ...(pick === undefined ? {} : { pick }) });
  if (options.cancelled?.()) return null;
  if ('chat' in opened) {
    // Whose file it is shows only when all of its chats are looked at, which was the time before.
    return { read: { input, result: owner === undefined ? opened.chat : { ...opened.chat, owner }, ...(pick === undefined ? {} : { pick }) } };
  }
  const all = opened.choose.chats;
  // A very long chat is not counted to the end, so somebody may have written earlier.
  const chats = all.filter((chat) => chat.people.length === 2 && (chat.wrote === 2 || chat.more));
  if (chats.length === 0) throw new EngineFailure({ code: 'no-chats', detail: `${all.length} chats, none between two people` });
  const whose = opened.choose.owner === undefined ? {} : { owner: opened.choose.owner };
  // One chat is not a choice.
  if (chats.length === 1) return openBrought(services, input, { ...options, pick: chats[0]!.id, ...whose });
  const groups = all.filter((chat) => chat.people.length > 2).length;
  return { choose: { input, chats, groups, solo: all.length - chats.length - groups, ...whose } };
}

/** The app an export came from: the two WhatsApp formats are one app. */
const appOf = (source: string) => source.split('-')[0];

/** Whether a stored chat can be the one that was read: the same app and the same two names. The
 *  sample is nobody's chat, and until "which one is you" is answered there is nothing to keep. */
function sameNames(stored: ChatRecord, read: ImportResult): boolean {
  const names = read.participants.map((p) => p.name);
  return (
    !stored.sample &&
    stored.meAnswered &&
    appOf(stored.source) === appOf(read.source) &&
    stored.participants.length === names.length &&
    stored.participants.every((p) => names.includes(p.name))
  );
}

/**
 * Look for the chat among those that are stored, and work out what the two are together. Names
 * alone prove nothing (there are two Anas), so the messages decide: a stored chat that shares
 * some comes first, and `merged.already` says whether any do.
 */
export async function findKnown(services: Services, read: Read, options: StepOptions = {}): Promise<Known | null> {
  const candidates = (await services.storage.listChats()).filter((chat) => sameNames(chat, read.result));
  let found: Known | null = null;
  for (const stored of candidates) {
    const messages = await services.storage.getMessages(stored.id);
    if (!messages) continue;
    const newer = await inTheOrderOf(services, stored, read);
    const merged = await services.engine.merge({ stored: messages, newer: newer.messages, me: stored.me }, { onProgress: options.onProgress });
    if (options.cancelled?.()) return null;
    if (merged.already > 0) return { read, stored, merged };
    found ??= { read, stored, merged };
  }
  return found;
}

/** When nothing in the new file proves whether the day or the month comes first, the stored chat
 *  knows: the same phone wrote both. */
async function inTheOrderOf(services: Services, stored: ChatRecord, { input, pick, result }: Read): Promise<ImportResult> {
  if (result.dateOrderDecided || stored.dateOrder === result.dateOrder || stored.dateOrder === 'ymd') return result;
  const opened = await services.engine.importChat(input, { dateOrder: stored.dateOrder, ...(pick === undefined ? {} : { pick }) });
  return 'chat' in opened ? opened.chat : result;
}

/** True when the new export holds nothing that the stored chat lacks: there is nothing to ask. */
export const nothingNew = ({ merged }: Known): boolean => merged.already > 0 && merged.added === 0 && merged.changed === 0 && !merged.datesTurned;

/** Store a chat that was read as a chat of its own. Null when it was cancelled meanwhile. */
export const keepRead = (services: Services, { input, result }: Read, cancelled?: () => boolean): Promise<ChatRecord | null> =>
  storeRead(services, result, { fileName: input.name, cancelled });

/**
 * The very same chat, brought before and left at "which one is you": going back from that
 * question and choosing the file once more must not make two of it. With other messages in it,
 * or answered, it is a matter for findKnown.
 */
export async function findUnanswered(services: Services, { result }: Read): Promise<ChatRecord | null> {
  const names = result.participants.map((p) => p.name);
  const same = (chat: ChatRecord) =>
    !chat.sample &&
    !chat.meAnswered &&
    chat.source === result.source &&
    chat.dateOrder === result.dateOrder &&
    chat.messageCount === messageCount(result.messages) &&
    chat.firstIso === (result.stats.range[0] ?? null) &&
    chat.lastIso === (result.stats.range[1] ?? null) &&
    chat.participants.length === names.length &&
    chat.participants.every((p) => names.includes(p.name));
  return (await services.storage.listChats()).find(same) ?? null;
}

/**
 * Put the merged chat in the place of the stored one. Resolves with null when the stored chat
 * is not the same any more (deleted or changed in another tab): the caller looks again.
 */
export async function updateKnown(services: Services, { read, stored, merged }: Known): Promise<ChatRecord | null> {
  const now = Date.now();
  const { stats, flags, messages, participants } = merged;
  const chat: ChatRecord = {
    ...stored,
    fileName: read.input.name,
    source: read.result.source,
    // The newer export proved that the dates had been read the wrong way round.
    ...(merged.datesTurned ? { dateOrder: read.result.dateOrder } : {}),
    linesRead: read.result.linesRead,
    linesUnparsed: read.result.linesUnparsed,
    participants,
    messageCount: messageCount(messages),
    firstIso: stats.range[0] ?? null,
    lastIso: stats.range[1] ?? null,
    // Also what tells this version from the one before it (see replaceChat).
    importedAt: Math.max(now, stored.importedAt + 1),
  };
  try {
    await services.storage.replaceChat(stored, { chat, messages, numbers: { chatId: stored.id, me: stored.me, stats, flags, computedAt: now } });
  } catch (error) {
    if (error instanceof ChatMissing) return null;
    throw new SaveFailure(error);
  }
  return chat;
}

/** What an update did, told once on the chat's overview. */
export interface UpdateNote {
  chatId: string;
  added: number;
  already: number;
  changed: number;
}

let note: UpdateNote | null = null;

/** Remember what to say on the overview that opens next. In memory only: it is news, not data. */
export function leaveNote(next: UpdateNote | null): void {
  note = next;
}

export const noteFor = (chatId: string): UpdateNote | null => (note?.chatId === chatId ? note : null);
