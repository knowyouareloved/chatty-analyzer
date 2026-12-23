import { messageCount } from '../engine/compact';
import type { Services } from '../services';
import { ChatMissing, type ChatRecord } from '../storage';

/** Thrown when a chat was read or counted but could not be written to on-device storage. */
export class SaveFailure extends Error {
  constructor(cause: unknown) {
    super('The chat could not be saved on the device.', { cause });
    this.name = 'SaveFailure';
  }
}

/** Thrown when the chat was deleted (for example in another tab) before the answer arrived. */
export class ChatGone extends Error {
  constructor() {
    super('The chat is no longer stored on this device.');
    this.name = 'ChatGone';
  }
}

/**
 * Record who the user is in a chat and count everything again with that knowledge, so every
 * number says "you" and "them" the right way round. If the chat's day/month order was
 * undecided, `dateOrder` is the user's answer: when it differs from the parser's guess the
 * chat is read again from its kept text. Either way the kept text is then removed.
 */
export async function answerWho(
  services: Services,
  chat: ChatRecord,
  me: string,
  dateOrder?: 'dmy' | 'mdy',
): Promise<ChatRecord> {
  const { storage, engine } = services;
  let messages = await storage.getMessages(chat.id);
  if (!messages) throw new ChatGone();
  let next: ChatRecord = { ...chat, me, meAnswered: true };

  if (!chat.dateOrderDecided && dateOrder) {
    if (dateOrder !== chat.dateOrder) {
      const raw = await storage.getRawText(chat.id);
      if (raw !== undefined) {
        const opened = await engine.importChat({ kind: 'text', name: chat.fileName, text: raw }, { dateOrder });
        // A text is one chat; only files hold several.
        if (!('chat' in opened)) throw new ChatGone();
        const again = opened.chat;
        messages = again.messages;
        next = {
          ...next,
          source: again.source,
          linesRead: again.linesRead,
          linesUnparsed: again.linesUnparsed,
          participants: again.participants,
          messageCount: messageCount(again.messages),
        };
      }
    }
    next = { ...next, dateOrder, dateOrderDecided: true };
  }

  const { stats, flags } = await engine.analyze(messages, me);
  next = { ...next, firstIso: stats.range[0] ?? null, lastIso: stats.range[1] ?? null };
  try {
    await storage.replaceChat(chat, {
      chat: next,
      // They are written again only to drop the text that was kept for the date question.
      ...(chat.dateOrderDecided ? {} : { messages }),
      numbers: { chatId: chat.id, me, stats, flags, computedAt: Date.now() },
    });
    // What rested on another "you" went with it, in the same step (see replaceChat). The agreement
    // for a report needs no clearing: it only ever covers the exact text it was given for.
  } catch (error) {
    // Deleted, or joined with a newer export, in another tab while this was being counted.
    if (error instanceof ChatMissing) throw new ChatGone();
    throw new SaveFailure(error);
  }
  // With the dates read the other way round a report describes a different chat.
  if (next.dateOrder !== chat.dateOrder) await storage.deleteNarrative(chat.id);
  return next;
}
