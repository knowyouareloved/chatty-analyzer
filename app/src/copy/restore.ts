import type { Services } from '../services';
import { EngineFailure } from '../engine/protocol';
import { SaveFailure } from '../flows/importChat';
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
 * Take a copy back. The whole file is read and checked before anything is written; then each
 * chat goes in by itself, with its numbers, its report and its replies. What is already on
 * this device stays untouched, and no agreement comes back with a chat.
 */
export async function restoreCopy({ storage, engine }: Pick<Services, 'storage' | 'engine'>, file: Blob, now = Date.now()): Promise<Restored> {
  if (file.size > COPY_MAX_BYTES) throw new EngineFailure({ code: 'too-large', detail: `${file.size} bytes` });
  const copy = await engine.readCopy(new Uint8Array(await file.arrayBuffer()));
  const out: Restored = { back: 0, here: 0, open: null };
  for (const { chat, messages, raw, report, stats, flags } of copy.chats) {
    const put = storage.restoreChat({
      chat,
      messages,
      ...(raw === undefined ? {} : { raw }),
      numbers: { chatId: chat.id, me: chat.me, stats, flags, computedAt: now },
      ...(report ? { report } : {}),
      replies: copy.replies.filter((reply) => reply.chatId === chat.id),
    });
    const added = await put.catch((error: unknown) => {
      throw new SaveFailure(error);
    });
    if (added) {
      out.back++;
      if (chat.meAnswered && (out.open === null || chat.id === copy.settings.lastChatId)) out.open = chat.id;
    } else out.here++;
  }
  await storage.restoreReplies(copy.replies.filter((reply) => reply.chatId === null));
  const settings = await storage.getSettings();
  if (settings.language === undefined && copy.settings.language) await storage.setSetting('language', copy.settings.language);
  void storage.requestPersistence();
  return out;
}
