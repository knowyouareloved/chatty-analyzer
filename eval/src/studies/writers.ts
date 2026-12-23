// Synthetic writers for the style study. A writer is a bundle of habits (how long, which
// marks, which abbreviations, which laugh) drawn at random from a seed and applied to
// sentences that everybody shares, so that two writers differ in how they write and never in
// what they write about. The habits include several that a StyleProfile does not record
// (abbreviations, dropped apostrophes, stretched words, tags at the end), and they wobble from
// day to day, so the profile is not measured on a copy of itself.
import { rng, type Rng } from '../rng';
import type { Lang } from '../lines';

type Slots = Record<string, readonly string[]>;

const EN_SLOTS: Slots = {
  place: ['the library', 'the station', 'my place', 'the gym', 'the office', 'the market', 'the park', 'my sister\'s', 'the café', 'campus'],
  food: ['pasta', 'soup', 'pancakes', 'curry', 'toast', 'tacos', 'a salad', 'leftovers', 'noodles', 'cereal'],
  thing: ['the essay', 'the laundry', 'my shift', 'the slides', 'the dishes', 'that report', 'the reading', 'my running', 'the form', 'the playlist'],
  film: ['the film', 'the game', 'that show', 'the concert', 'the new season', 'the podcast', 'the book', 'the match'],
  adj: ['long', 'good', 'strange', 'quiet', 'busy', 'nice', 'slow', 'fun', 'cold', 'loud'],
  time: ['tonight', 'tomorrow', 'on friday', 'later', 'this weekend', 'after lunch', 'next week', 'in the morning'],
};
const EN = ['I am at {place}', 'did you eat already?', 'I just finished {thing}', 'today was so {adj}', 'do you want to see {film} {time}?', 'I made {food} again', 'how was {film}?',
  'I still have to do {thing}', 'are you going to {place} {time}?', 'you would have liked {film}', 'I am so tired', 'what are you doing {time}?', 'the bus was {adj} today', 'I forgot {thing}',
  'that is really {adj}', 'I will tell you {time}', 'can you send me the photo?', 'I do not know what to cook because I only have {food}', 'I am on my way to {place}', 'please remind me about {thing} {time}',
  'did you sleep well?', 'I think it will be {adj}', 'we should go to {place} {time}', 'I have been thinking about {film}', 'there was nobody at {place}', 'your idea was {adj}', 'I cannot come {time}', 'who told you that?',
  'I am going to bed', 'thank you for {food}', 'it is raining again at {place}', 'I love this song'];

const ES_SLOTS: Slots = {
  place: ['la biblioteca', 'la estación', 'mi casa', 'el gimnasio', 'la oficina', 'el mercado', 'el parque', 'la cafetería', 'la uni', 'el centro'],
  food: ['pasta', 'sopa', 'tortitas', 'curry', 'tostadas', 'tacos', 'ensalada', 'arroz', 'fideos', 'cereales'],
  thing: ['el ensayo', 'la colada', 'mi turno', 'las diapositivas', 'los platos', 'ese informe', 'la lectura', 'el formulario', 'la lista', 'la maleta'],
  film: ['la película', 'el partido', 'esa serie', 'el concierto', 'la temporada nueva', 'el pódcast', 'el libro'],
  adj: ['largo', 'bueno', 'raro', 'tranquilo', 'lento', 'divertido', 'frío', 'bonito'],
  time: ['esta noche', 'mañana', 'el viernes', 'luego', 'este finde', 'después de comer', 'la semana que viene'],
};
const ES = ['estoy en {place}', '¿ya comiste?', 'acabo de terminar {thing}', 'el día fue muy {adj}', '¿quieres ver {film} {time}?', 'hice {food} otra vez', '¿qué tal {film}?', 'todavía tengo que hacer {thing}',
  '¿vas a {place} {time}?', 'te habría gustado {film}', 'estoy muy cansado', '¿qué haces {time}?', 'el autobús iba {adj} hoy', 'se me olvidó {thing}', 'eso es muy {adj}', 'te cuento {time}', '¿me mandas la foto?',
  'no sé qué cocinar porque solo tengo {food}', 'voy de camino a {place}', 'recuérdame lo de {thing} {time}, por favor', '¿dormiste bien?', 'creo que será {adj}', 'deberíamos ir a {place} {time}', 'he estado pensando en {film}',
  'no había nadie en {place}', 'tu idea era {adj}', 'no puedo ir {time}', '¿quién te dijo eso?', 'me voy a la cama', 'gracias por {food}', 'está lloviendo otra vez en {place}', 'me encanta esta canción'];

const JA_SLOTS: Slots = {
  place: ['図書館', '駅', '家', 'ジム', '会社', '市場', '公園', 'カフェ', '大学', '本屋'],
  food: ['パスタ', 'スープ', 'カレー', 'ラーメン', 'サラダ', 'うどん', 'おにぎり', 'パン'],
  thing: ['レポート', '洗濯', 'バイト', 'スライド', '皿洗い', '課題', '読書', '書類'],
  film: ['映画', '試合', 'ドラマ', 'ライブ', '新しいアニメ', 'ラジオ', '本'],
  time: ['今夜', '明日', '金曜', 'あとで', '週末', '昼のあと', '来週'],
};
// Each Japanese line in a plain and a polite form.
const JA: readonly (readonly [string, string])[] = [['いま{place}にいる', 'いま{place}にいます'], ['もうご飯食べた？', 'もうご飯食べましたか？'], ['{thing}やっと終わった', '{thing}やっと終わりました'], ['今日は長かった', '今日は長かったです'],
  ['{time}{film}見る？', '{time}{film}見ますか？'], ['また{food}作った', 'また{food}作りました'], ['{film}どうだった？', '{film}どうでしたか？'], ['まだ{thing}が残ってる', 'まだ{thing}が残ってます'], ['{time}{place}行く？', '{time}{place}行きますか？'],
  ['{film}きっと気に入ると思う', '{film}きっと気に入ると思います'], ['すごく眠い', 'すごく眠いです'], ['{time}何してる？', '{time}何してますか？'], ['バスが遅れてた', 'バスが遅れてました'], ['{thing}忘れてた', '{thing}忘れてました'], ['{time}話すね', '{time}話しますね'],
  ['写真送ってくれる？', '写真送ってもらえますか？'], ['{food}しかなくて何作ろうか迷ってる', '{food}しかなくて何作ろうか迷ってます'], ['{place}に向かってる', '{place}に向かってます'], ['よく眠れた？', 'よく眠れましたか？'], ['{time}{place}行こう', '{time}{place}行きましょう'],
  ['ずっと{film}のこと考えてた', 'ずっと{film}のこと考えてました'], ['{place}誰もいなかった', '{place}誰もいませんでした'], ['{time}は行けない', '{time}は行けません'], ['誰に聞いたの？', '誰に聞いたんですか？'], ['そろそろ寝る', 'そろそろ寝ます'], ['また雨降ってる', 'また雨降ってます'], ['この曲好き', 'この曲好きです']];

const EMOJI = ['😂', '🥺', '😭', '❤️', '🙏', '😅', '🙃', '😊', '✨', '🔥', '👍', '🥲', '😴', '🙈', '💀', '😍', '🌧️', '🍝', '☕', '🎉', '👀', '🤍', '😎', '🫠'];
const LAUGH: Record<Lang, readonly string[]> = { en: ['haha', 'lol', 'lmao', 'hahaha', 'hehe'], es: ['jaja', 'jajaja', 'jeje', 'xd'], ja: ['笑', 'w', 'www', '草'] };
const OPENERS: Record<Lang, readonly string[]> = { en: ['ok', 'wait', 'honestly', 'so', 'hey', 'well', 'oh', 'hmm', 'dude', 'right'], es: ['oye', 'bueno', 'pues', 'vale', 'ay', 'mira', 'uy', 'hey', 'a ver'], ja: ['えっと、', 'てか、', 'ねえ、', 'あ、', 'まあ、', 'うん、', 'ちなみに、', 'おー、'] };
const TAGS: Record<Lang, readonly string[]> = { en: ['tho', 'ngl', 'tbh', 'you know', 'or something', 'I guess'], es: ['la verdad', 'eh', '¿sabes?', 'o algo así', 'creo'], ja: ['かな', 'けど', 'たぶん', 'ね', 'よ'] };
const SHORT: Record<Lang, Record<string, string>> = {
  en: { you: 'u', your: 'ur', because: 'bc', tomorrow: 'tmrw', please: 'pls', are: 'r', 'really': 'rly', tonight: 'tn', 'thank you': 'ty', 'do not know': 'dunno' },
  es: { que: 'q', porque: 'xq', 'por favor': 'porfa', también: 'tmb', estoy: 'toy', mañana: 'mñn', 'fin de semana': 'finde' },
  ja: { ありがとう: 'あざす', すごく: 'めっちゃ', だった: 'やった', とても: '超' },
};

interface Writer {
  lang: Lang;
  /** The text of one message on this day (days change the habits a little). */
  write(day: number): string;
}

const fill = (r: Rng, template: string, slots: Slots): string => template.replace(/\{(\w+)\}/g, (_, k: string) => r.pick(slots[k] as readonly string[]));

/** A writer. `content` decides what is said, `seed` how. */
export function makeWriter(lang: Lang, seed: number): Writer {
  const h = rng(seed * 7919 + 13);
  // Beta-like draws: most people are near 0 or 1 on a habit, some in between.
  const habit = (): number => { const x = h.next(); return x < 0.35 ? x * 0.2 : x > 0.75 ? 0.7 + (x - 0.75) * 1.1 : 0.07 + (x - 0.35) * 1.5; };
  const clauses = 1 + h.next() * 1.4;
  const lower = habit();
  const period = habit() * 0.7;
  const noMark = habit();
  const exclaim = habit() * 0.4;
  const emojiRate = habit() * 0.5;
  const emoji = Array.from({ length: 3 }, () => h.pick(EMOJI));
  const laughRate = habit() * 0.35;
  const laugh = h.pick(LAUGH[lang]);
  const opener = h.pick(OPENERS[lang]);
  const openerRate = habit() * 0.3;
  const tag = h.pick(TAGS[lang]);
  const tagRate = habit() * 0.25;
  const shortRate = habit();
  const apostrophe = habit();
  const stretch = habit() * 0.2;
  const polite = habit();
  const words = Object.entries(SHORT[lang]).filter(() => h.chance(0.6));
  const r = rng(seed * 104729 + 7);
  return {
    lang,
    write(day: number): string {
      const mood = 0.75 + 0.5 * rng(seed * 31 + day).next(); // this day's share of every habit
      const on = (p: number): boolean => r.chance(Math.min(0.98, p * mood));
      const parts: string[] = [];
      const count = Math.max(1, Math.round(clauses * mood - 0.5 + r.next()));
      for (let i = 0; i < count; i++) {
        if (lang === 'ja') parts.push(fill(r, r.pick(JA)[on(polite) ? 1 : 0], JA_SLOTS));
        else parts.push(fill(r, r.pick(lang === 'en' ? EN : ES), lang === 'en' ? EN_SLOTS : ES_SLOTS));
      }
      let text = parts.join(lang === 'ja' ? '。' : r.chance(0.5) ? ', ' : lang === 'es' ? ' y ' : ' and ');
      if (lang !== 'ja') {
        if (on(shortRate)) for (const [a, b] of words) text = text.replace(new RegExp(`(?<![\\p{L}])${a}(?![\\p{L}])`, 'giu'), b);
        text = text.replace(/\bI am\b/g, "I'm").replace(/\bcannot\b/g, "can't").replace(/\bdo not\b/g, "don't").replace(/\bthat is\b/g, "that's");
        if (on(apostrophe)) text = text.replaceAll("'", '');
        if (on(stretch)) text = text.replace(/\b(so|muy|really)\b/, (w) => w + (w.at(-1) as string).repeat(3));
      } else if (on(shortRate)) for (const [a, b] of words) text = text.replaceAll(a, b);
      const question = /[?？]$/.test(text);
      if (question && on(noMark)) text = text.slice(0, -1);
      if (lang === 'es' && on(noMark)) text = text.replaceAll('¿', '');
      if (on(tagRate)) text += (lang === 'ja' ? '' : ' ') + tag;
      if (on(openerRate)) text = opener + (lang === 'ja' ? '' : ' ') + text;
      if (lang !== 'ja') text = on(lower) ? text.toLowerCase() : (text[0] as string).toUpperCase() + text.slice(1);
      if (!/[?？]$/.test(text)) text += on(exclaim) ? (lang === 'ja' ? '！' : '!') : on(period) ? (lang === 'ja' ? '。' : '.') : '';
      if (on(laughRate)) text += (lang === 'ja' ? '' : ' ') + laugh;
      if (on(emojiRate)) text += (lang === 'ja' ? '' : ' ') + r.pick(emoji);
      return text;
    },
  };
}

/** What a careful assistant tends to write when nobody asks it to sound like anyone: whole
 *  sentences, capitals, full stops, a warm mark at the end. The contrast for the style rule. */
export const ASSISTANT: Record<Lang, readonly string[]> = {
  en: ['That sounds wonderful! I would love to hear more about it whenever you have a moment. How are you feeling about everything?', 'I completely understand. Thank you for telling me, it means a lot to me that you shared this. 😊', 'Absolutely! Let me know what time works best for you, and I will make sure to be there. ✨',
    'I really appreciate you reaching out. It has been a long day, but hearing from you makes it so much better.', 'Of course! There is no rush at all, so please take all the time you need. I am here whenever you are ready to talk.'],
  es: ['¡Qué maravilla! Me encantaría que me contaras más cuando tengas un momento. ¿Cómo te sientes con todo esto?', 'Lo entiendo perfectamente. Gracias por contármelo, significa mucho para mí que lo hayas compartido conmigo. 😊', '¡Por supuesto! Dime qué hora te viene mejor y me aseguraré de estar allí. ✨',
    'Te agradezco mucho que me hayas escrito. Ha sido un día largo, pero saber de ti lo mejora muchísimo.', '¡Claro que sí! No hay ninguna prisa, así que tómate todo el tiempo que necesites. Aquí estaré cuando quieras hablar.'],
  ja: ['それは素晴らしいですね！お時間のあるときに、ぜひもっと詳しくお話を聞かせてください。今のお気持ちはいかがですか？', 'お気持ちはよくわかります。話してくださって本当にありがとうございます。とても嬉しいです。😊', 'もちろんです！ご都合のよいお時間を教えていただければ、必ずそちらに伺います。✨',
    'ご連絡いただきありがとうございます。長い一日でしたが、あなたからのメッセージで元気が出ました。', '大丈夫ですよ。急ぐ必要はまったくありませんので、ゆっくりお考えください。いつでもお話を伺います。'],
};
