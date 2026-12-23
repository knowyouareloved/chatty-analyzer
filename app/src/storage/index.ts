import type { CompactMessages } from '../engine/compact';
import { getChat, listChats, saveChat, updateChat } from './chats';
import { Connection } from './connection';
import { deleteConsent, getConsent, listConsents, saveConsentForChat } from './consents';
import { deleteChat, deleteEverything, type EraseResult } from './erase';
import { getMessages, getRawText } from './messages';
import { deleteNarrative, getNarrative, saveNarrativeForChat } from './narratives';
import type { ReplyFeedback } from '../core';
import type { ChatRecord, ConsentRecord, NarrativeRecord, ReplyConsentRecord, ReplyRecord, Settings, StatsRecord } from './records';
import {
  deleteChatReplies,
  deleteReply,
  deleteReplyConsent,
  getReply,
  getReplyConsent,
  listReplies,
  listReplyConsents,
  saveReply,
  saveReplyConsent,
  setReplyFeedback,
} from './replies';
import { getSettings, setSetting } from './settings';
import { getStats, saveStats } from './stats';

export { ChatMissing, StorageUnavailable } from './connection';
export type { EraseResult } from './erase';
export { newId } from './records';
export { consentCovers } from './consents';
export type { ChatRecord, ConsentRecord, Language, NarrativeRecord, ReplyConsentRecord, ReplyRecord, Settings, StatsRecord } from './records';

/** Everything the app does with on-device storage. Screens depend on this interface, so
 *  tests can hand them an in-memory database. */
export interface Storage {
  listChats(): Promise<ChatRecord[]>;
  getChat(id: string): Promise<ChatRecord | undefined>;
  saveChat(chat: ChatRecord, messages: CompactMessages, raw?: string): Promise<void>;
  updateChat(id: string, patch: Partial<Omit<ChatRecord, 'id'>>): Promise<ChatRecord | undefined>;
  getMessages(chatId: string): Promise<CompactMessages | undefined>;
  getRawText(chatId: string): Promise<string | undefined>;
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
  /** Rejects with ChatMissing when its chat is gone, "you" changed, or everything was deleted. */
  saveReply(record: ReplyRecord): Promise<void>;
  getReply(id: string): Promise<ReplyRecord | undefined>;
  /** Newest first; with a chat id, only that chat's. */
  listReplies(chatId?: string): Promise<ReplyRecord[]>;
  deleteReply(id: string): Promise<void>;
  setReplyFeedback(id: string, text: string, feedback: ReplyFeedback | null): Promise<ReplyRecord | undefined>;
  /** Rejects with ChatMissing, as saveConsent does. */
  saveReplyConsent(record: ReplyConsentRecord, me: string | null): Promise<void>;
  getReplyConsent(chatId: string): Promise<ReplyConsentRecord | undefined>;
  listReplyConsents(): Promise<ReplyConsentRecord[]>;
  deleteReplyConsent(chatId: string): Promise<void>;
  /** Every reply kept for a chat, and its standing agreement. */
  deleteChatReplies(chatId: string): Promise<void>;
  getSettings(): Promise<Settings>;
  setSetting<K extends keyof Settings>(name: K, value: Settings[K]): Promise<void>;
  deleteChat(chatId: string): Promise<void>;
  deleteEverything(): Promise<EraseResult>;
  /** Ask the browser not to evict our data under storage pressure. Best effort. */
  requestPersistence(): Promise<boolean>;
  close(): Promise<void>;
}

export interface StorageOptions {
  /** Another tab deleted everything (or upgraded the database): what this tab holds in
   *  memory is no longer what is stored. The app reloads, so a tab never goes on showing
   *  chats that were deleted in another one. */
  onChangedElsewhere?: () => void;
}

export function createStorage(factory: IDBFactory = globalThis.indexedDB, options: StorageOptions = {}): Storage {
  const c = new Connection(factory, undefined, options.onChangedElsewhere);
  return {
    listChats: () => listChats(c),
    getChat: (id) => getChat(c, id),
    saveChat: (chat, messages, raw) => saveChat(c, chat, messages, raw),
    updateChat: (id, patch) => updateChat(c, id, patch),
    getMessages: (chatId) => getMessages(c, chatId),
    getRawText: (chatId) => getRawText(c, chatId),
    saveStats: (record) => saveStats(c, record),
    getStats: (chatId) => getStats(c, chatId),
    getConsent: (chatId) => getConsent(c, chatId),
    listConsents: () => listConsents(c),
    saveConsent: (record, me) => saveConsentForChat(c, record, me),
    deleteConsent: (chatId) => deleteConsent(c, chatId),
    getNarrative: (chatId) => getNarrative(c, chatId),
    saveNarrative: (record, me) => saveNarrativeForChat(c, record, me),
    deleteNarrative: (chatId) => deleteNarrative(c, chatId),
    saveReply: (record) => saveReply(c, record),
    getReply: (id) => getReply(c, id),
    listReplies: (chatId) => listReplies(c, chatId),
    deleteReply: (id) => deleteReply(c, id),
    setReplyFeedback: (id, text, feedback) => setReplyFeedback(c, id, text, feedback),
    saveReplyConsent: (record, me) => saveReplyConsent(c, record, me),
    getReplyConsent: (chatId) => getReplyConsent(c, chatId),
    listReplyConsents: () => listReplyConsents(c),
    deleteReplyConsent: (chatId) => deleteReplyConsent(c, chatId),
    deleteChatReplies: (chatId) => deleteChatReplies(c, chatId),
    getSettings: () => getSettings(c),
    setSetting: (name, value) => setSetting(c, name, value),
    deleteChat: (chatId) => deleteChat(c, chatId),
    deleteEverything: () => deleteEverything(c),
    requestPersistence,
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
