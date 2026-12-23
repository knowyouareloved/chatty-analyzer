// Made-up exports of the four kinds RUMU reads, as files for a browser to pick. Nobody in them
// exists. The shapes are those core/tests/open.test.ts describes.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { strToU8, zipSync } from 'fflate';

const SAMPLE = fileURLToPath(new URL('../../reference/examples/sample_chat.txt', import.meta.url));

const file = (name, mimeType, bytes) => ({ name, mimeType, buffer: Buffer.from(bytes) });
const json = (value) => strToU8(JSON.stringify(value));
/** Instagram writes the bytes of UTF-8 one by one, as if each were a letter. */
const spelled = (text) => [...strToU8(text)].map((byte) => String.fromCharCode(byte)).join('');

const DAY = 86_400_000;
const NOON = Date.UTC(2025, 2, 1, 12);

/** One chat's file: `lines` are [who, what], a minute apart, on the given day. */
function thread(people, day, lines) {
  const messages = lines.map(([who, what], i) => ({ sender_name: spelled(people[who]), timestamp_ms: NOON + day * DAY + i * 60_000, content: spelled(what) })).reverse();
  return json({ participants: people.map((name) => ({ name: spelled(name) })), messages, title: spelled(people.length > 2 ? 'Trip' : people[0]), is_still_participant: true, thread_path: 'inbox/x' });
}

export const INSTAGRAM = {
  owner: 'Leo Brandt',
  /** Latest first, as the list has to show them. */
  names: ['蓮', 'Tomás 🌵', 'Ana'],
  /** Words of a chat that is not picked: they must not be on the device afterwards. */
  unpicked: 'the blue umbrella',
};

/** An Instagram archive: three chats between two people, a group, a request nobody answered. */
export function instagramZip() {
  const inbox = 'your_instagram_activity/messages/inbox';
  const talk = [[0, 'are you awake'], [1, 'mañana ❤️'], [0, 'ok, tomorrow then'], [1, 'yes']];
  return file(
    'instagram-leo-2025-03-20.zip',
    'application/zip',
    zipSync({
      [`${inbox}/ana_1/message_1.json`]: thread(['Ana', INSTAGRAM.owner], 1, [[0, `I found ${INSTAGRAM.unpicked}`], [1, 'where']]),
      [`${inbox}/tomas_2/message_1.json`]: thread(['Tomás 🌵', INSTAGRAM.owner], 5, talk),
      [`${inbox}/ren_3/message_1.json`]: thread(['蓮', INSTAGRAM.owner], 9, [[0, 'おはよう'], [1, 'おはよう！']]),
      [`${inbox}/trip_4/message_1.json`]: thread(['Ana', 'Tomás 🌵', INSTAGRAM.owner], 7, [[0, 'who drives'], [1, 'me'], [2, 'thanks']]),
      'your_instagram_activity/messages/message_requests/shop_5/message_1.json': thread(['Shop', INSTAGRAM.owner], 2, [[0, 'sale']]),
    }),
  );
}

/** The same archive in the format Instagram offers first. */
export const instagramHtmlZip = () =>
  file('instagram-html.zip', 'application/zip', zipSync({ 'your_instagram_activity/messages/inbox/ana_1/message_1.html': strToU8('<html><body>Ana</body></html>') }));

/** Many chats, for the search field. */
export function longInstagramZip(count = 40) {
  const names = Array.from({ length: count }, (_, i) => `Person ${i + 1}`);
  return file('instagram-many.zip', 'application/zip', zipSync(Object.fromEntries(names.map((name, i) => [`messages/inbox/p_${i}/message_1.json`, thread([name, INSTAGRAM.owner], i, [[0, 'hi'], [1, 'hello']])]))));
}

/** One chat exported from Telegram Desktop. */
export function telegramJson() {
  const from = (who, id, minute, text) => ({ id, type: 'message', date: `2025-03-01T10:0${minute}:00`, date_unixtime: String(Date.UTC(2025, 2, 1, 10, minute) / 1000), from: who, from_id: `user${who.length}`, text });
  return file('result.json', 'application/json', json({
    name: 'Mira Holt', type: 'personal_chat', id: 77,
    messages: [from('Mira Holt', 1, 0, 'did you land?'), from(INSTAGRAM.owner, 2, 1, 'just now'), from('Mira Holt', 3, 2, ['call me, ', { type: 'bold', text: 'please' }])],
  }));
}

/** The sample chat as somebody's own WhatsApp export: whole, as it was some months before
 *  (`lines`), or with a few messages that came after it (`more`). */
export function whatsapp({ lines, more } = {}) {
  const all = readFileSync(SAMPLE, 'utf8').trimEnd().split('\n');
  const kept = lines === undefined ? all : all.slice(0, lines);
  if (more) kept.push('[13/06/2026, 10:00:00] Maya Ortiz: home safe', '[13/06/2026, 10:02:00] Leo Brandt: good');
  return file(lines === undefined ? 'WhatsApp Chat - Maya (new).txt' : 'WhatsApp Chat - Maya.txt', 'text/plain', strToU8(`${kept.join('\n')}\n`));
}

/** Another chat of two people with the same names. */
export const otherMaya = () =>
  file('WhatsApp Chat - Maya 2.txt', 'text/plain', strToU8('[13/01/2023, 10:00:00] Maya Ortiz: is this the plumber\n[13/01/2023, 10:05:00] Leo Brandt: wrong number, sorry\n'));
