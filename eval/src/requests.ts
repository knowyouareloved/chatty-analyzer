// From a chat case to the request the app would send: the same steps the app takes.
import { buildNarrativeRequest, computeStats, parseChat, type NarrativeRequest } from '@rumu/core';
import { exportText, type ChatCase } from './chats';

const cache = new Map<string, NarrativeRequest>();

export function requestFor(c: ChatCase): NarrativeRequest {
  let request = cache.get(c.id);
  if (!request) {
    const chat = parseChat(exportText(c), c.source === 'line' ? {} : { dateOrder: 'dmy' });
    const stats = computeStats(chat.messages, { me: c.names.you });
    request = buildNarrativeRequest(chat.messages, stats, { me: c.names.you, lang: c.lang, sendNames: c.sendNames === true });
    cache.set(c.id, request);
  }
  return request;
}
