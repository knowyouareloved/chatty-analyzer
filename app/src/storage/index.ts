import type { CompactMessages } from '../engine/compact';
import { getChat, listChats, saveChat, updateChat } from './chats';
import { Connection } from './connection';
import { deleteChat, deleteEverything, type EraseResult } from './erase';
import { getMessages, getRawText } from './messages';
import type { ChatRecord, Settings, StatsRecord } from './records';
import { getSettings, setSetting } from './settings';
import { getStats, saveStats } from './stats';

export { StorageUnavailable } from './connection';
export type { EraseResult } from './erase';
export { newId } from './records';
export type { ChatRecord, Language, Settings, StatsRecord } from './records';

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
