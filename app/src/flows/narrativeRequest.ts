import type { NarrativeLang, NarrativeRequest } from '../core';
import type { Services } from '../services';
import type { ChatRecord } from '../storage';
import { ChatGone } from './answerWho';

/**
 * Work out exactly what would be sent to the narrator for a chat, from what is stored on the
 * device. Sends nothing: the engine has no network. The result is what the consent screen
 * shows, and the only thing that is ever sent.
 */
export async function prepareRequest(
  services: Pick<Services, 'storage' | 'engine'>,
  chat: ChatRecord,
  lang: NarrativeLang,
  sendNames: boolean,
): Promise<NarrativeRequest> {
  const [messages, record] = await Promise.all([services.storage.getMessages(chat.id), services.storage.getStats(chat.id)]);
  if (!messages || !record) throw new ChatGone();
  // If "which one is you" was skipped, the stats still call one person B: that is "you".
  const me = chat.me ?? record.stats.people.B;
  const { request } = await services.engine.prepare({ messages, stats: record.stats, me, lang, sendNames });
  return request;
}
