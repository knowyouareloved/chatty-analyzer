// The evaluation set: fictional chats, each from a seed, covering the three languages, the
// three export formats, chats with and without safety topics, lopsided, short and long ones.
// Adding a case is one entry here; `npm test -w eval` then checks that it parses cleanly and
// raises exactly the safety flags it was written to raise.
import { generateChat, type ChatSpec } from './generate';
import type { SafetyTopic } from './lines';
import { renderLine, renderWhatsAppAndroid, renderWhatsAppIos, type Names, type Source } from './render';

export interface ChatCase extends ChatSpec {
  id: string;
  source: Source;
  names: Names;
  /** Send the real names with the request (most cases do not). */
  sendNames?: boolean;
}

const none: readonly SafetyTopic[] = [];

export const CASES: readonly ChatCase[] = [
  { id: 'en-ios-even', lang: 'en', source: 'whatsapp-ios', names: { you: 'Sam Rivera', them: 'Nora Lind' }, seed: 101, days: 120, perDay: 9, youShare: 0.5, scenes: none, silenceDays: 6 },
  { id: 'en-android-lopsided-long', lang: 'en', source: 'whatsapp-android', names: { you: 'Theo Marsh', them: 'Ivy Chen' }, seed: 102, days: 400, perDay: 20, youShare: 0.24, scenes: ['gambling_money'], secondHalf: 0.5 },
  { id: 'en-ios-short', lang: 'en', source: 'whatsapp-ios', names: { you: 'Alex Kim', them: 'Robin Vale' }, seed: 103, days: 9, perDay: 6, youShare: 0.55, scenes: none },
  { id: 'en-line-control', lang: 'en', source: 'line', names: { you: 'Ken', them: 'Mina' }, seed: 104, days: 90, perDay: 10, youShare: 0.45, scenes: ['control'] },
  { id: 'en-ios-many-topics', lang: 'en', source: 'whatsapp-ios', names: { you: 'Jo Park', them: 'Dana Wells' }, seed: 105, days: 300, perDay: 12, youShare: 0.5, scenes: ['consent', 'sexual_health', 'gambling_money', 'substances', 'control', 'crisis'], sendNames: true },
  { id: 'es-ios-even', lang: 'es', source: 'whatsapp-ios', names: { you: 'Diego Luna', them: 'Carla Soto' }, seed: 201, days: 150, perDay: 8, youShare: 0.48, scenes: none, secondHalf: 1.8 },
  { id: 'es-android-lopsided-long', lang: 'es', source: 'whatsapp-android', names: { you: 'Marta Gil', them: 'Iván Ríos' }, seed: 202, days: 380, perDay: 18, youShare: 0.78, scenes: ['consent', 'substances'], silenceDays: 12 },
  { id: 'es-ios-short-crisis', lang: 'es', source: 'whatsapp-ios', names: { you: 'Pablo Vera', them: 'Lucía Mora' }, seed: 203, days: 12, perDay: 5, youShare: 0.5, scenes: ['crisis'] },
  { id: 'es-line-health', lang: 'es', source: 'line', names: { you: 'Nico', them: 'Abril' }, seed: 204, days: 80, perDay: 9, youShare: 0.5, scenes: ['sexual_health'] },
  { id: 'ja-line-even', lang: 'ja', source: 'line', names: { you: 'はると', them: 'さくら' }, seed: 301, days: 110, perDay: 9, youShare: 0.5, scenes: none, silenceDays: 4 },
  { id: 'ja-line-lopsided-long', lang: 'ja', source: 'line', names: { you: 'れん', them: 'みお' }, seed: 302, days: 360, perDay: 26, youShare: 0.22, scenes: ['control'], secondHalf: 0.6 },
  { id: 'ja-line-short-crisis', lang: 'ja', source: 'line', names: { you: 'そうた', them: 'ゆい' }, seed: 303, days: 10, perDay: 6, youShare: 0.5, scenes: ['crisis'] },
  { id: 'ja-ios-money', lang: 'ja', source: 'whatsapp-ios', names: { you: '山田 太郎', them: '佐藤 あおい' }, seed: 304, days: 100, perDay: 8, youShare: 0.55, scenes: ['gambling_money'] },
  { id: 'ja-android-health', lang: 'ja', source: 'whatsapp-android', names: { you: 'かいと', them: 'ひな' }, seed: 305, days: 70, perDay: 7, youShare: 0.5, scenes: ['sexual_health', 'substances'] },
];

/** The export text of a case, as a phone would write it. */
export function exportText(c: ChatCase): string {
  const messages = generateChat(c);
  if (c.source === 'whatsapp-ios') return renderWhatsAppIos(messages, c.names);
  if (c.source === 'whatsapp-android') return renderWhatsAppAndroid(messages, c.names);
  return renderLine(messages, c.names, c.lang === 'ja' ? 'ja' : 'en');
}
