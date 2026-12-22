// Masking: phone numbers, e-mail addresses and links inside a message are replaced before the
// message can become an excerpt. They identify people and accounts, and a writer needs none
// of them. The marks are the same in every language so the reader of the consent screen and
// the model see one fixed form: [email], [link], [phone].
//
// The rule errs towards masking: a long run of digits that is not a phone number (an order
// number, a card number, "1 000 000") is masked too, as [phone]. Dates such as 2025-05-24 or 24/05/2025 are kept.

export const MASK_EMAIL = '[email]';
export const MASK_LINK = '[link]';
export const MASK_PHONE = '[phone]';
/** The three marks, and a pattern that finds them in an excerpt (for highlighting). */
export const MASK_TOKENS: readonly string[] = [MASK_EMAIL, MASK_LINK, MASK_PHONE];
export const MASK_PATTERN = /\[(?:email|link|phone)\]/g;

// Letters of scripts that put spaces between words, and digits of any script. A phone number
// or a host name glued to one of these is part of a longer word ("abc1234567", "i.e.me") and
// is left alone. Japanese and Chinese are written without spaces, so "電話は09012345678です"
// has a phone number in it: a kana or kanji before or after never stops a mask.
const WORDY = '\\p{Script=Latin}\\p{Script=Cyrillic}\\p{Script=Greek}\\p{N}';

// name@host.tld, with ＠, "(at)" or "[at]" for the sign. The name is Latin letters and digits,
// and the last label of the host is ASCII letters, so the sentence around an address written
// inside Japanese text stays: "メールはleo@example.jpです" keeps メールは and です.
const EMAIL = new RegExp(`[${WORDY}._%+-]+(?:[@＠]|\\s?(?:\\(at\\)|\\[at\\])\\s?)[\\p{L}\\p{N}-]+(?:\\.[\\p{L}\\p{N}-]+)*\\.[A-Za-z]+(?![${WORDY}])`, 'gu');

// Three forms of a link:
//   1. a scheme or "www.", and everything up to the next space or bracket;
//   2. host.ending/path with any ending: a path after a host is a link whatever the ending, and
//      the whole of it goes, so no part of "maps.app.goo.gl/AbC" is left behind;
//   3. a bare host with a well-known ending. This list is short on purpose ("see you tmrw.ok"
//      must not become a link), and endings that are also everyday words (me, be, it, in, us,
//      es, co, de, to) count only in form 2: "youtu.be/abc", not "i.e.me".
const TLD = 'com|org|net|edu|gov|io|app|dev|info|tv|gg|ly|mx|ar|cl|jp|uk|fr|br|ca|au|kr|cn|ai|eu|ru|ch|nl|se|xyz|shop|club|link|site|online|page|cc|fm';
const REST = `[^\\s<>"'「」『』）)]`;
// Without a scheme, a path is not taken to run on into Japanese text or its punctuation.
const PATH = `[^\\s<>"'「」『』（）()、。！？\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}]`;
const HOST = `(?<![${WORDY}@.])(?:[a-z0-9-]+\\.)+`;
const LINK = new RegExp(
  `(?:https?:\\/\\/|www\\.)${REST}+` +
  `|${HOST}[a-z]{2,}\\/${PATH}+` +
  `|${HOST}(?:${TLD})(?![${WORDY}])(?:[/?#]${PATH}*)?`,
  'giu',
);
const TRAILING = /[.,;:!?。、！？…]+$/u;

const DIGIT = '0-9０-９';
const PHONE = new RegExp(`(?<![${WORDY}])[+＋]?[(（]?[${DIGIT}][${DIGIT} \\u00a0().（）\\-‐-―ー－/]{5,}[${DIGIT}]`, 'gu');
const DATE_LIKE = new RegExp(`^(?:[${DIGIT}]{4}[-/.][${DIGIT}]{1,2}[-/.][${DIGIT}]{1,2}|[${DIGIT}]{1,2}[-/.][${DIGIT}]{1,2}[-/.][${DIGIT}]{2,4})$`, 'u');
const countDigits = (s: string): number => s.replace(new RegExp(`[^${DIGIT}]`, 'gu'), '').length;

/** The text with e-mail addresses, links and phone numbers replaced by fixed marks. Masking a
 *  masked text changes nothing. Never throws. */
export function maskPrivate(text: string): string {
  let out = text.replace(EMAIL, MASK_EMAIL);
  out = out.replace(LINK, (m) => {
    const tail = TRAILING.exec(m)?.[0] ?? '';
    return MASK_LINK + tail;
  });
  out = out.replace(PHONE, (m) => {
    const digits = countDigits(m);
    // Seven digits or more. No upper limit: a card or an account number is longer than any
    // phone number and no less private.
    if (digits < 7 || DATE_LIKE.test(m)) return m;
    return MASK_PHONE;
  });
  return out;
}

/** Does the text carry a link or an e-mail address (in any form maskPrivate would replace)?
 *  The checker asks this of a narrative: a report has no reason to send its reader anywhere. */
export function hasLinkOrAddress(text: string): boolean {
  return text.replace(EMAIL, MASK_EMAIL).replace(LINK, MASK_LINK) !== text;
}
