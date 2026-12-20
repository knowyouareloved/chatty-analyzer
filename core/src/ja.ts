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

/** ごめん (and ごめんね, ごめんなさい), すみません, 申し訳ない, 許して. */
export const JA_APOLOGY = /ごめん|ゴメン|すみません|すいません|申し訳|許して/;

/** The Japanese phrase ledger: label -> pattern, in the order the stats list them. */
export const JA_LEXICON: readonly (readonly [label: string, pattern: RegExp])[] = [
  ['おはよう', /おはよ/],
  ['おやすみ', /おやすみ/],
  ['ありがとう', /ありがと|あざす|あざっす/],
  ['ごめん', JA_APOLOGY],
  ['会いたい', /会いたい|逢いたい|あいたい/],
  ['かわいい', /かわいい|可愛い|カワイイ/],
  ['おつかれ', /おつかれ|お疲れ/],
  ['今どこ', /今どこ|いまどこ|どこにいる/],
  ['怒ってる？', /怒ってる|おこってる|怒ってない/],
  ['さみしい', /寂しい|淋しい|さみしい|さびしい/],
  // 笑 as a laugh mark (not 笑顔, 笑う), a run of w (not www.example.com), one w after Japanese
  // at the end of the message, and 草 at the end of the message (not 草むしり).
  ['笑 / www', /笑(?=$|[\s!！?？。、…笑w)）])|(?<![a-z])w{2,}(?![a-z./])|(?<=[^\x00-\x7f])w$|草(?=[\s!！。…w]*$)/],
  ['了解', /了解|りょうかい|りょ(?=$|[!！。ー〜\s])/],
];
