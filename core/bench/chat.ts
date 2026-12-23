// A large synthetic chat for the benchmark: seeded, fictional, shaped like a real one (short
// messages, bursts, some long ones, media, calls, emoji, both people, English and Spanish).
import { rand } from '../tests/helpers/gen';

const LINES = ['hey', 'hi', 'u up?', 'lol', 'ok', 'sounds good', 'making pasta', 'im so tired 🥺', 'what are you doing later', 'good morning',
  'goodnight ❤️', 'gn', 'miss you', 'i love you', 'ily', 'sorry', 'sry my phone died', 'its not that deep', 'bruh', 'haha', 'wya', 'are you mad',
  'proud of you', 'can we talk tonight', 'call me when you can', 'did you eat', 'the train is late again', 'that movie was so good 😂😂',
  'hola', 'buenas noches mi amor', 'te quiero', 'te extraño', 'perdón', 'jajaja', 'no es para tanto', '¿dónde estás?', 'qué día tan largo',
  'ok but seriously we need to talk about the weekend because i think your mum is coming and i have not cleaned anything',
  'lost 400 on the match', 'who were you with', '\u200eimage omitted', '\u200esticker omitted', '\u200eVoice call, \u200e12 min',
  'This message was deleted', 'first line\nsecond line\nthird line', 'yeah', 'maybe', 'idk', 'fine', 'same', 'omg', 'wait what'];

const pad = (n: number): string => (n < 10 ? '0' + n : String(n));

const PLACES = 'station beach office kitchen park airport library gym market bridge museum hotel bakery garden cinema'.split(' ');

/** A WhatsApp iOS export with `count` messages over a few years. `varied` writes a different
 *  text nearly every time, as people do; without it the same forty lines come back, which is
 *  kind to anything that remembers what it has read. */
export function bigWhatsAppChat(count: number, seed = 42, varied = false): string {
  const r = rand(seed);
  const people = ['Maya Ortiz', 'Leo Brandt'];
  const out: string[] = [];
  let t = Date.UTC(2021, 0, 1, 8, 0, 0);
  let who = 0;
  for (let i = 0; i < count; i++) {
    t += 1000 * (1 + r.below(r.pick([20, 40, 60, 90, 300, 1800, 7200, 30000])));
    if (r.chance(0.55)) who = 1 - who;
    const d = new Date(t);
    out.push(`[${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}, ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}] ${people[who]}: ${varied && r.chance(0.8) ? `${r.pick(LINES)} ${r.pick(LINES)} ${r.pick(PLACES)} ${r.below(100_000).toString(36)}` : r.pick(LINES)}`);
  }
  return out.join('\n') + '\n';
}

const JA_LINES = ['おはよう', 'おはよ〜 今日も早いね', '昼なに食べた？', 'ラーメン🍜 写真送るね', 'うまそう笑', '今日はおつかれさま', '映画の予定どうする？', '了解！楽しみ',
  'おやすみ', '今どこ？', 'ごめん、電車遅れてる🙏', '大丈夫だよ ゆっくりで', '今日ありがとう！映画よかったね', '大好きだよ', 'なにこれwww', '草', 'ここのカフェ今度行きたい',
  '会いたい', '[スタンプ]', '[写真]', '☎ 通話時間 12:34', '月曜つらい…', 'がんばれ〜 帰ったら電話しよ', '来週の土曜日に東京スカイツリーに行きませんか'];

/** A Japanese LINE export with `count` messages. */
export function bigLineChat(count: number, seed = 43): string {
  const r = rand(seed);
  const people = ['さくら', 'はると'];
  const out: string[] = ['[LINE] さくらとのトーク履歴', '保存日時：2025/04/08 22:10', ''];
  let t = Date.UTC(2021, 0, 1, 8, 0, 0);
  let day = '';
  let who = 0;
  for (let i = 0; i < count; i++) {
    t += 1000 * (60 + r.below(r.pick([120, 300, 1800, 7200, 30000])));
    if (r.chance(0.55)) who = 1 - who;
    const d = new Date(t);
    const date = `${d.getUTCFullYear()}/${pad(d.getUTCMonth() + 1)}/${pad(d.getUTCDate())}`;
    if (date !== day) {
      if (day !== '') out.push('');
      out.push(`${date}(${'日月火水木金土'[d.getUTCDay()]})`);
      day = date;
    }
    out.push(`${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}\t${people[who]}\t${r.pick(JA_LINES)}`);
  }
  return out.join('\n') + '\n';
}
