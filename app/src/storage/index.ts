import type { CompactMessages } from '../engine/compact';
import { getChat, listChats, replaceChat, saveChat, updateChat, type ChatUpdate } from './chats';
import { Connection } from './connection';
import { deleteConsent, getConsent, listConsents, saveConsentForChat } from './consents';
import { deleteChat, deleteEverything, type EraseResult } from './erase';
import { getMessages, getRawText } from './messages';
import { deleteNarrative, getNarrative, listNarratives, saveNarrativeForChat } from './narratives';
import type { ReplyFeedback } from '../core';
import type { ChatRecord, ConsentRecord, NarrativeRecord, ReplyConsentRecord, ReplyRecord, Settings, StatsRecord } from './records';
import {
  clearFeedback,
  clearHistory,
  deleteReply,
  deleteReplyConsent,
  getReply,
  getReplyConsent,
  listReplies,
  listReplyConsents,
  saveReply,
  saveReplyConsent,
  setReplyCopied,
  setReplyFeedback,
} from './replies';
import { restoreAll, type RestoredChat } from './restore';
import { getSettings, setSetting } from './settings';
import { getStats, saveStatsForChat } from './stats';

export { ChatMissing, StorageUnavailable } from './connection';
export type { ChatUpdate } from './chats';
export type { EraseResult } from './erase';
export type { RestoredChat } from './restore';
export { newId } from './records';
export { consentCovers } from './consents';
export type { ChatRecord, ConsentRecord, Language, NarrativeRecord, ReplyConsentRecord, ReplyRecord, Settings, StatsRecord } from './records';

/** Everything the app does with on-device storage. Screens depend on this interface, so
 *  tests can hand them an in-memory database. */
export interface Storage {
  listChats(): Promise<ChatRecord[]>;
  getChat(id: string): Promise<ChatRecord | undefined>;
  saveChat(chat: ChatRecord, messages: CompactMessages, raw?: string, numbers?: StatsRecord): Promise<void>;
  updateChat(id: string, patch: Partial<Omit<ChatRecord, 'id'>>): Promise<ChatRecord | undefined>;
  /** Put a chat merged with a newer export in the place of the stored one, in one transaction.
   *  Rejects with ChatMissing when the stored chat is no longer the one it was merged from. */
  replaceChat(from: ChatRecord, update: ChatUpdate): Promise<void>;
  getMessages(chatId: string): Promise<CompactMessages | undefined>;
  getRawText(chatId: string): Promise<string | undefined>;
  /** Rejects with ChatMissing when the chat is gone, or "you" is somebody else in it by now. */
  saveStats(record: StatsRecord): Promise<void>;
  getStats(chatId: string): Promise<StatsRecord | undefined>;
  /** The agreement to send a chat's request to the narrator, if the user gave one. */
  getConsent(chatId: string): Promise<ConsentRecord | undefined>;
  listConsents(): Promise<ConsentRecord[]>;
  /** Rejects with ChatMissing when the chat is not stored: nothing is kept for a deleted chat.
   *  With `me`, also when "you" is no longer that person (changed here or in another tab). */
  saveConsent(record: ConsentRecord, me?: string | null): Promise<void>;
  deleteConsent(chatId: string): Promise<void>;
  /** The written report of a chat, if one was made and passed the check. */
  getNarrative(chatId: string): Promise<NarrativeRecord | undefined>;
  /** Rejects with ChatMissing, as saveConsent does. */
  saveNarrative(record: NarrativeRecord, me?: string | null): Promise<void>;
  deleteNarrative(chatId: string): Promise<void>;
  listNarratives(): Promise<NarrativeRecord[]>;
  /** Rejects with ChatMissing when its chat is gone, "you" changed, or everything was deleted. */
  saveReply(record: ReplyRecord): Promise<void>;
  getReply(id: string): Promise<ReplyRecord | undefined>;
  /** Newest first; with a chat id, only that chat's. */
  listReplies(chatId?: string): Promise<ReplyRecord[]>;
  deleteReply(id: string): Promise<void>;
  /** Every kept set of replies and every written report; the chats stay. */
  clearHistory(): Promise<void>;
  /** Every thumb; the drafts stay. */
  clearFeedback(): Promise<void>;
  setReplyCopied(id: string, text: string): Promise<ReplyRecord | undefined>;
  setReplyFeedback(id: string, text: string, feedback: ReplyFeedback | null): Promise<ReplyRecord | undefined>;
  /** Rejects with ChatMissing, as saveConsent does. */
  saveReplyConsent(record: ReplyConsentRecord, me: string | null): Promise<void>;
  getReplyConsent(chatId: string): Promise<ReplyConsentRecord | undefined>;
  listReplyConsents(): Promise<ReplyConsentRecord[]>;
  deleteReplyConsent(chatId: string): Promise<void>;
  /** Put back the chats of a copy, with what was made from them, and the replies that belong to no
   *  chat: all in one transaction. Resolves with the ids of the chats that were not here yet. */
  restoreAll(entries: readonly RestoredChat[], loose: readonly ReplyRecord[], cancelled?: () => boolean): Promise<string[]>;
  getSettings(): Promise<Settings>;
  setSetting<K extends keyof Settings>(name: K, value: Settings[K]): Promise<void>;
  deleteChat(chatId: string): Promise<void>;
  deleteEverything(): Promise<EraseResult>;
  /** Ask the browser not to evict our data under storage pressure. Best effort. */
  requestPersistence(): Promise<boolean>;
  /** Another tab changed something this one may be showing or working on. */
  onElsewhere(listener: (change: ElsewhereChange) => void): () => void;
  close(): Promise<void>;
}

/** What another tab did to a chat. `changed`: it was read again, or "you" is someone else.
 *  `agreement`: an agreement to send parts of it was taken back. */
export interface ElsewhereChange {
  chatId: string;
  what: 'deleted' | 'changed' | 'agreement';
}

/** The part of a BroadcastChannel used here. */
export interface Channel {
  postMessage(message: unknown): void;
  addEventListener(type: 'message', listener: (event: { data: unknown }) => void): void;
}

export interface StorageOptions {
  /** Another tab deleted everything (or upgraded the database): what this tab holds in
   *  memory is no longer what is stored. The app reloads, so a tab never goes on showing
   *  chats that were deleted in another one. */
  onChangedElsewhere?: () => void;
  /** Reaches RUMU's other tabs. It carries chat ids and nothing from any chat. */
  channel?: Channel | null;
}

function isElsewhereChange(value: unknown): value is ElsewhereChange {
  const v = value as Partial<ElsewhereChange> | null;
  return typeof v === 'object' && v !== null && typeof v.chatId === 'string' && (v.what === 'deleted' || v.what === 'changed' || v.what === 'agreement');
}

export function createStorage(factory: IDBFactory = globalThis.indexedDB, options: StorageOptions = {}): Storage {
  const c = new Connection(factory, undefined, options.onChangedElsewhere);
  const listeners = new Set<(change: ElsewhereChange) => void>();
  options.channel?.addEventListener('message', ({ data }) => {
    if (isElsewhereChange(data)) for (const listener of [...listeners]) listener(data);
  });
  /** Tell the other tabs, once it is true. */
  const then = async (chatId: string, what: ElsewhereChange['what'], work: Promise<void>): Promise<void> => {
    await work;
    options.channel?.postMessage({ chatId, what } satisfies ElsewhereChange);
  };
  return {
    listChats: () => listChats(c),
    getChat: (id) => getChat(c, id),
    saveChat: (chat, messages, raw, numbers) => then(chat.id, 'changed', saveChat(c, chat, messages, raw, numbers)),
    updateChat: (id, patch) => updateChat(c, id, patch),
    replaceChat: (from, update) => then(from.id, 'changed', replaceChat(c, from, update)),
    getMessages: (chatId) => getMessages(c, chatId),
    getRawText: (chatId) => getRawText(c, chatId),
    saveStats: (record) => saveStatsForChat(c, record),
    getStats: (chatId) => getStats(c, chatId),
    getConsent: (chatId) => getConsent(c, chatId),
    listConsents: () => listConsents(c),
    saveConsent: (record, me) => saveConsentForChat(c, record, me),
    deleteConsent: (chatId) => then(chatId, 'agreement', deleteConsent(c, chatId)),
    getNarrative: (chatId) => getNarrative(c, chatId),
    saveNarrative: (record, me) => saveNarrativeForChat(c, record, me),
    deleteNarrative: (chatId) => deleteNarrative(c, chatId),
    listNarratives: () => listNarratives(c),
    saveReply: (record) => saveReply(c, record),
    getReply: (id) => getReply(c, id),
    listReplies: (chatId) => listReplies(c, chatId),
    deleteReply: (id) => deleteReply(c, id),
    clearHistory: () => clearHistory(c),
    clearFeedback: () => clearFeedback(c),
    setReplyCopied: (id, text) => setReplyCopied(c, id, text),
    setReplyFeedback: (id, text, feedback) => setReplyFeedback(c, id, text, feedback),
    saveReplyConsent: (record, me) => saveReplyConsent(c, record, me),
    getReplyConsent: (chatId) => getReplyConsent(c, chatId),
    listReplyConsents: () => listReplyConsents(c),
    deleteReplyConsent: (chatId) => then(chatId, 'agreement', deleteReplyConsent(c, chatId)),
    restoreAll: async (entries, loose, cancelled) => {
      const back = await restoreAll(c, entries, loose, cancelled);
      for (const chatId of back) options.channel?.postMessage({ chatId, what: 'changed' } satisfies ElsewhereChange);
      return back;
    },
    getSettings: () => getSettings(c),
    setSetting: (name, value) => setSetting(c, name, value),
    deleteChat: (chatId) => then(chatId, 'deleted', deleteChat(c, chatId)),
    deleteEverything: () => deleteEverything(c),
    requestPersistence,
    onElsewhere(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    close: () => c.close(),
  };
}

async function requestPersistence(): Promise<boolean> {
  try {
    const manager = globalThis.navigator?.storage;
    if (!manager || typeof manager.persist !== 'function') return false;
    if (typeof manager.persisted === 'function' && (await manager.persisted())) return true;
    return await manager.persist();
  } catch {
    return false;
  }
}
