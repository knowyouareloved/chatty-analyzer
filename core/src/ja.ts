// Japanese: affection, apologies, the phrase ledger and word segmentation.
//
// These are ADDITIONS to the Python reference, which knows English and Spanish only. They
// never change a reference number: computeStats reports them under a separate `ja` key, and
// only when the chat contains Japanese or the caller asks for it.
//
// Japanese has no spaces and no word boundaries a regex can lean on, so each list is short
// and made of phrases that mean one thing in everyday texting. Matching is done on text
// normalised with NFKC and lowercased: half-width ｶﾅ becomes カナ and full-width ｗ becomes w.

/** Hiragana or katakana: the sign that a text is Japanese (kanji alone could be Chinese). */
const KANA = /[\u3040-\u30ff\uff66-\uff9f]/;
/** Any character the patterns below could match. A quick filter before the real work. */
const JAPANESE_SCRIPT = /[\u3040-\u30ff\u3400-\u9fff\uff66-\uff9f]/;

export function hasKana(text: string): boolean {
  return KANA.test(text);
}

export function hasJapaneseScript(text: string): boolean {
  return JAPANESE_SCRIPT.test(text);
}

/** The form the Japanese patterns are matched against. */
export function normalizeJa(text: string): string {
  return text.normalize('NFKC').toLowerCase();
}

/** 大好き / 愛してる / 好きだよ. Not 大好きな…, which describes a favourite thing, and not a
 *  bare 好き, which is as often about food as about a person. */
export const JA_AFFECTION = /愛して(?:る|ます|います)|あいしてる|大好き(?!な)|だいすき(?!な)|好きだよ|すきだよ|好きやで/;

/** ごめん (and ごめんね, ごめんなさい), すみません, 申し訳ない, 許して. Not ごめんください,
 *  which is what you call out at someone's door. */
export const JA_APOLOGY = /ごめん(?!くださ)|ゴメン|すみません|すいません|申し訳|許して/;

/** The Japanese phrase ledger: label -> pattern, in the order the stats list them. */
export const JA_LEXICON: readonly (readonly [label: string, pattern: RegExp])[] = [
  ['おはよう', /おはよ/],
  ['おやすみ', /おやすみ/],
  ['ありがとう', /ありがと|あざす|あざっす/],
  ['ごめん', JA_APOLOGY],
  ['会いたい', /会いたい|逢いたい|(?<![しりきちいみけえ])あいたい/],
  ['かわいい', /かわいい|可愛い|カワイイ/],
  ['おつかれ', /おつかれ|お疲れ/],
  ['今どこ', /今どこ|いまどこ|どこにいる/],
  ['怒ってる？', /怒ってる|(?<![がは])おこってる|怒ってない/],
  ['さみしい', /寂しい|淋しい|さみしい|さびしい/],
  // 笑 as a laugh mark (not 笑顔, 笑う), a run of w (not www.example.com), one w after Japanese
  // at the end of the message, and 草 at the end of the message (not 草むしり).
  ['笑 / www', /笑(?=$|[\s!！?？。、…笑w)）])|(?<![a-z])w{2,}(?![a-z./])|(?<=[^\x00-\x7f])w$|草(?=[\s!！。…w]*$)/],
  ['了解', /了解|りょうかい|りょ(?=$|[!！。ー〜\s])/],
];

// ---- Word segmentation for top words ----
//
// Japanese is written without spaces, so "words" have to be found. Intl.Segmenter (built into
// Node, Safari, Chrome and recent Firefox) splits text with a dictionary. From its pieces only
// content-bearing ones are kept: at least two characters, made of kanji and/or katakana
// (映画, 予定, カフェ, 東京). Pieces in hiragana are particles, endings and fragments.

const CONTENT_WORD = /^[\u3400-\u9fff々〆ヶ\u30a1-\u30faー]{2,}$/;
const CONTENT_RUN = /[\u3400-\u9fff々〆ヶ]{2,}|[\u30a1-\u30faー]{2,}/g;

/** Words that are everywhere and say nothing about a chat. */
export const JA_STOP: ReadonlySet<string> = new Set(['今日', '明日', '昨日', '自分', '本当', '感じ', '大丈夫', '了解', '時間', '今度', '一緒']);

interface WordSegmenter {
  segment(text: string): Iterable<{ segment: string; isWordLike?: boolean }>;
}
let segmenter: WordSegmenter | null | undefined;

function wordSegmenter(): WordSegmenter | null {
  if (segmenter === undefined) {
    const ctor = typeof Intl === 'undefined' ? undefined : (Intl as { Segmenter?: new (locale: string, o: { granularity: 'word' }) => WordSegmenter }).Segmenter;
    segmenter = ctor ? new ctor('ja', { granularity: 'word' }) : null;
  }
  return segmenter;
}

/** Fallback when Intl.Segmenter is missing: unbroken runs of kanji and runs of katakana.
 *  Coarser than the dictionary (東京スカイツリー gives 東京 and スカイツリー), never wrong
 *  about where a script changes. */
export function japaneseWordsByScript(text: string): string[] {
  return (normalizeJa(text).match(CONTENT_RUN) ?? []).filter((w) => !JA_STOP.has(w));
}

/** The countable Japanese words of a message, in order. `useSegmenter: false` forces the
 *  fallback (used by tests and by runtimes without Intl.Segmenter). */
export function japaneseWords(text: string, useSegmenter = true): string[] {
  const seg = useSegmenter ? wordSegmenter() : null;
  if (seg === null) return japaneseWordsByScript(text);
  const words: string[] = [];
  for (const piece of seg.segment(normalizeJa(text))) {
    if (piece.isWordLike && CONTENT_WORD.test(piece.segment) && !JA_STOP.has(piece.segment)) words.push(piece.segment);
  }
  return words;
}

/** The countable words of many messages at once, in order. Same words as calling
 *  japaneseWords on each message, but the segmenter is started once instead of once per
 *  message, which is several times faster on a long chat (a line break always ends a word). */
export function japaneseWordsOfAll(texts: readonly string[], useSegmenter = true): string[] {
  return japaneseWords(texts.join('\n'), useSegmenter);
}

/** Every word-like piece of an already normalised text, particles included, in order: for
 *  comparing texts rather than counting content. Without Intl.Segmenter: runs of one script. */
export function japaneseSegments(text: string, useSegmenter = true): string[] {
  const seg = useSegmenter ? wordSegmenter() : null;
  if (seg === null) return text.match(/[\u3400-\u9fff々〆ヶ]+|[\u3040-\u309f]+|[\u30a0-\u30ff]+|[\p{L}\p{N}]+/gu) ?? [];
  const out: string[] = [];
  for (const piece of seg.segment(text)) if (piece.isWordLike) out.push(piece.segment);
  return out;
}
