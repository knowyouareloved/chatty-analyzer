// Masking: phone numbers, e-mail addresses and links inside a message are replaced before the
// message can become an excerpt. They identify people and accounts, and a writer needs none
// of them. The marks are the same in every language so the reader of the consent screen and
// the model see one fixed form: [email], [link], [phone].
//
// The rule errs towards masking: a long run of digits that is not a phone number (an order
// number, "1 000 000") is masked too. Dates such as 2025-05-24 or 24/05/2025 are kept.

export const MASK_EMAIL = '[email]';
export const MASK_LINK = '[link]';
export const MASK_PHONE = '[phone]';
/** The three marks, and a pattern that finds them in an excerpt (for highlighting). */
export const MASK_TOKENS: readonly string[] = [MASK_EMAIL, MASK_LINK, MASK_PHONE];
export const MASK_PATTERN = /\[(?:email|link|phone)\]/g;

const EMAIL = /[\p{L}\p{N}._%+-]+[@＠][\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu;

// A scheme, "www.", or a bare host with a well-known ending. The ending list is short on
// purpose ("see you tmrw.ok" must not become a link), and endings that are also everyday words
// (me, be, it, in, us, es, co, de) only count when a path follows: "youtu.be/abc", not "i.e.me".
const TLD = 'com|org|net|edu|gov|io|app|dev|info|tv|gg|ly|mx|ar|cl|jp|uk|fr|br|ca|au|kr|cn';
const TLD_WORDS = 'me|be|it|in|us|es|co|de';
const REST = `[^\\s<>"'「」『』）)]`;
const LINK = new RegExp(
  `(?:https?:\\/\\/|www\\.)${REST}+` +
  `|(?<![\\p{L}\\p{N}@.])(?:[a-z0-9-]+\\.)+(?:(?:${TLD})(?![\\p{L}\\p{N}])(?:[/?#]${REST}*)?|(?:${TLD_WORDS})\\/${REST}+)`,
  'giu',
);
const TRAILING = /[.,;:!?。、！？…]+$/u;

const DIGIT = '0-9０-９';
const PHONE = new RegExp(`(?<![\\p{L}\\p{N}])[+＋]?[(（]?[${DIGIT}][${DIGIT} \\u00a0().（）\\-‐-―ー－/]{5,}[${DIGIT}]`, 'gu');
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
    if (digits < 7 || digits > 15 || DATE_LIKE.test(m)) return m;
    return MASK_PHONE;
  });
  return out;
}
