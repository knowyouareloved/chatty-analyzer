import type { Services } from '../services';
import { EngineFailure } from '../engine/protocol';
import { SaveFailure } from '../flows/importChat';
import type { RestoredChat } from '../storage';
import { COPY_MAX_BYTES, looksLikeCopy } from './format';

export interface Restored {
  /** Chats that came back. */
  back: number;
  /** Chats that were already here, left as they are. */
  here: number;
  /** One that came back and knows who "you" is, to open next. */
  open: string | null;
}

/** Is the picked file one of RUMU's own copies? Reads its first few characters only. */
export async function isCopyFile(file: Blob): Promise<boolean> {
  try {
    return looksLikeCopy(await file.slice(0, 200).text());
  } catch {
    return false;
  }
}

/**
 * Take a copy back. The whole file is read and checked before anything is written; then all of it
 * goes in at once, each chat with its numbers, its report and its replies. What is already on
 * this device stays untouched, and no agreement comes back with a chat. Null when it was
 * cancelled, also while it was being written: then nothing was stored.
 */
export async function restoreCopy({ storage, engine }: Pick<Services, 'storage' | 'engine'>, file: Blob, { now = Date.now(), cancelled }: { now?: number; cancelled?: () => boolean } = {}): Promise<Restored | null> {
  if (file.size > COPY_MAX_BYTES) throw new EngineFailure({ code: 'too-large', detail: `${file.size} bytes` });
  const copy = await engine.readCopy(new Uint8Array(await file.arrayBuffer()));
  if (cancelled?.()) return null;
  const entries = copy.chats.map(({ chat, messages, raw, report, stats, flags }): RestoredChat => ({
    chat,
    messages,
    ...(raw === undefined ? {} : { raw }),
    numbers: { chatId: chat.id, me: chat.me, stats, flags, computedAt: now },
    ...(report ? { report } : {}),
    replies: copy.replies.filter((reply) => reply.chatId === chat.id),
  }));
  const back = await storage.restoreAll(entries, copy.replies.filter((reply) => reply.chatId === null), cancelled).catch((error: unknown) => {
    if (cancelled?.()) return null;
    throw new SaveFailure(error);
  });
  if (!back) return null;
  const known = copy.chats.filter(({ chat }) => chat.meAnswered && back.includes(chat.id)).map(({ chat }) => chat.id);
  const last = known.find((id) => id === copy.settings.lastChatId);
  const out: Restored = { back: back.length, here: entries.length - back.length, open: last ?? known[0] ?? null };
  const settings = await storage.getSettings();
  if (settings.language === undefined && copy.settings.language) await storage.setSetting('language', copy.settings.language);
  void storage.requestPersistence();
  return out;
}
