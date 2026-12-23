// Masking: phone numbers, e-mail addresses, links and account names (@handles) inside a message
// are replaced before the message can become an excerpt. They identify people and accounts,
// and a writer needs none of them. The marks are the same in every language so the reader of
// the consent screen and the model see one fixed form: [email], [link], [phone], [handle].
//
// The rule errs towards masking: a long run of digits that is not a phone number (an order
// number, a card number, "1 000 000") is masked too, as [phone]. Dates such as 2025-05-24 or 24/05/2025 are kept.

export const MASK_EMAIL = '[email]';
export const MASK_LINK = '[link]';
export const MASK_PHONE = '[phone]';
export const MASK_HANDLE = '[handle]';
/** The four marks, and a pattern that finds them in an excerpt (for highlighting). */
export const MASK_TOKENS: readonly string[] = [MASK_EMAIL, MASK_LINK, MASK_PHONE, MASK_HANDLE];
export const MASK_PATTERN = /\[(?:email|link|phone|handle)\]/g;

// Letters of scripts that put spaces between words, and digits of any script. A phone number
// or a host name glued to one of these is part of a longer word ("abc1234567", "i.e.me") and
// is left alone. Japanese and Chinese are written without spaces, so "電話は09012345678です"
// has a phone number in it: a kana or kanji before or after never stops a mask.
const WORDY = '\\p{Script=Latin}\\p{Script=Cyrillic}\\p{Script=Greek}\\p{N}';

// name@host.tld, with ＠, "(at)" or "[at]" for the sign. A name has 64 characters at most, by the
// standard; without that limit a wall of letters would be read once from each of them. The name is Latin letters and digits,
// and the last label of the host is ASCII letters, so the sentence around an address written
// inside Japanese text stays: "メールはleo@example.jpです" keeps メールは and です.
const EMAIL = new RegExp(`[${WORDY}._%+-]{1,64}(?:[@＠]|\\s?(?:\\(at\\)|\\[at\\])\\s?)[\\p{L}\\p{N}-]+(?:\\.[\\p{L}\\p{N}-]+)*\\.[A-Za-z]+(?![${WORDY}])`, 'gu');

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

// An account name, in two forms:
//   1. @name (also ＠, and the mention WhatsApp writes with a name between invisible marks).
//      Something that is only a time or a number after the sign is not one: "see you @ 5",
//      "@7pm". "im @home" is masked: nothing tells it from an account called home.
//   2. the name of a network, then the name: "ig: leo_b", "my insta is leo.b_99", "LINE ID：leo".
//      After a colon any name counts; after "is", "es" or は only one that looks like an account
//      (a digit, a dot or an underscore in it), so "my insta is private" stays. So does "snap is
//      mayaxo": nothing says that this is a name. Right after "insta", "ig", "snap", "tg" or
//      "tiktok" the same holds without any sign between: "insta leo.b_99".
const NAME = '[A-Za-z0-9_][A-Za-z0-9_.\\-]*[A-Za-z0-9_]';
const LIKE_ACCOUNT = `(?=[A-Za-z0-9_.\\-]*[0-9_.])(?![A-Za-z]+\\.(?:\\s|$))${NAME}`;
const NETWORK = '(?:instagram|insta|ig|snapchat|snap|sc|telegram|tg|tiktok|twitter|threads|discord|line|kakao|kakaotalk|wechat|skype|reddit|twitch|bereal|インスタグラム|インスタ|ツイッター|ライン|カカオ|ディスコード|ティックトック|スナチャ)';
const HANDLE_AT = new RegExp(`(?<![${WORDY}._])[@＠](?:\\u2068[^\\u2069\\n]{1,80}\\u2069|(?!\\d{1,2}(?:[:.]\\d{2})?\\s?(?:am|pm|h|時)?(?![A-Za-z0-9_]))(?!\\d+(?![A-Za-z0-9_.]))[\\p{Script=Latin}\\p{N}_][\\p{Script=Latin}\\p{N}_.\\-]*)`, 'giu');
const HANDLE_NAMED = new RegExp(
  `((?<![${WORDY}])${NETWORK}(?:\\s?(?:の)?\\s?(?:id|user(?:name)?|account|name|handle|usuario|cuenta|アカウント|アカ|垢|ユーザー名))?\\s?)` +
  `(?:([:：=]\\s?)[@＠]?(?!https?:)${NAME}(?:#\\d{4})?|((?:is|es|was|->|は|が|→)\\s?:?\\s?)[@＠]?${LIKE_ACCOUNT}(?:#\\d{4})?)`,
  'giu',
);
const HANDLE_AFTER = new RegExp(`((?<![${WORDY}])(?:instagram|insta|ig|snapchat|snap|telegram|tg|tiktok|インスタ)\\s)(?=[A-Za-z0-9_.\\-]*[A-Za-z])${LIKE_ACCOUNT}`, 'giu');
const HANDLE_ID = new RegExp(`((?<![${WORDY}])(?:id|user(?:name)?|usuario|ユーザー名)\\s?(?:[:：=]|は)\\s?)[@＠]?${LIKE_ACCOUNT}(?:#\\d{4})?|(?<![${WORDY}._])[A-Za-z0-9_.]{2,32}#\\d{4}(?!\\d)`, 'giu');

/** Account names replaced; the network's own name stays, so the sentence can still be read. */
function maskHandles(text: string): string {
  return text
    .replace(HANDLE_NAMED, (_m, network: string, colon: string | undefined, verb: string | undefined) => `${network}${colon ?? verb ?? ''}${MASK_HANDLE}`)
    .replace(HANDLE_AFTER, (_m, before: string) => `${before}${MASK_HANDLE}`)
    .replace(HANDLE_ID, (_m, before: string | undefined) => `${before ?? ''}${MASK_HANDLE}`)
    .replace(HANDLE_AT, (m) => {
      const tail = /[.\-]+$/.exec(m)?.[0] ?? '';
      return MASK_HANDLE + tail;
    });
}

const DIGIT = '0-9０-９';
const PHONE = new RegExp(`(?<![${WORDY}])[+＋]?[(（]?[${DIGIT}][${DIGIT} \\u00a0().（）\\-‐-―ー－/]{5,}[${DIGIT}]`, 'gu');
const DATE_LIKE = new RegExp(`^(?:[${DIGIT}]{4}[-/.][${DIGIT}]{1,2}[-/.][${DIGIT}]{1,2}|[${DIGIT}]{1,2}[-/.][${DIGIT}]{1,2}[-/.][${DIGIT}]{2,4})$`, 'u');
const countDigits = (s: string): number => s.replace(new RegExp(`[^${DIGIT}]`, 'gu'), '').length;

/** The text with e-mail addresses, links, account names and phone numbers replaced by fixed marks. Masking a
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
  return maskHandles(out);
}

/** Does the text carry a link, an e-mail address or an account name (in any form maskPrivate
 *  would replace)?
 *  The checker asks this of a narrative: a report has no reason to send its reader anywhere. */
export function hasLinkOrAddress(text: string): boolean {
  return maskHandles(text.replace(EMAIL, MASK_EMAIL).replace(LINK, MASK_LINK)) !== text;
}
