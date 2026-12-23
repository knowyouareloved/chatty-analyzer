import type { PreparedReply, ReplyInput } from '../core';
import type { Engine } from '../engine/client';
import type { ChatRecord, Storage } from '../storage';
import { ChatGone } from './answerWho';

/**
 * Work out what a message calls for, from what is stored on the device: whether to stop, and if
 * not, exactly what would be sent. Sends nothing: the engine has no network.
 * `chat` is null for a message from no stored chat. Throws ChatGone when it was deleted.
 */
export async function prepareChatReply(
  { storage, engine }: { storage: Pick<Storage, 'getMessages'>; engine: Pick<Engine, 'reply'> },
  chat: ChatRecord | null,
  input: ReplyInput,
): Promise<PreparedReply> {
  if (!chat) return engine.reply({ chat: null, input });
  const messages = await storage.getMessages(chat.id);
  // Without an answer to "which one is you" there is no "you" whose style could be learnt.
  if (!messages || chat.me === null) throw new ChatGone();
  return engine.reply({ chat: { messages, me: chat.me }, input });
}
