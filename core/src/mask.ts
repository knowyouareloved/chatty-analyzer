// Masking: phone numbers, e-mail addresses, links and account names (@handles) inside a message
// are replaced before the message can become an excerpt. They identify people and accounts,
// and a writer needs none of them. The marks are the same in every language so the reader of
// the consent screen and the model see one fixed form: [email], [link], [phone], [handle].
//
// The rule errs towards masking: a long run of digits that is not a phone number (an order
// number, a card number, "1 000 000") is masked too, as [phone]. Dates such as 2025-05-24 or 24/05/2025 are kept.
//
// Characters nobody can see are taken out first: one of them inside a number would hide it from
// the rules, and the reader of a preview would be asked to agree to something that is not shown.
import { withoutHidden } from './reading';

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
// and the last label of the host is ASCII (or Cyrillic) letters, so the sentence around an address written
// inside Japanese text stays: "メールはleo@example.jpです" keeps メールは and です.
const LOCAL = `[${WORDY}._%+-]{1,64}`;
const EMAIL = new RegExp(`${LOCAL}(?:[@＠]|\\s?[([{](?:at|@|arroba)[)\\]}]\\s?)[\\p{L}\\p{N}-]+(?:[.．][\\p{L}\\p{N}-]+)*[.．](?:xn--[a-z0-9-]+|[a-z]+|\\p{Script=Cyrillic}+)(?![${WORDY}])`, 'giu');
// The same as people say it: the provider without its ending ("leo@gmail"), a space beside the
// sign, or the words for the signs.
const PROVIDER = '(?:gmail|googlemail|hotmail|outlook|yahoo|ymail|icloud|protonmail|proton|gmx|live|msn|docomo|ezweb|softbank)';
const EMAIL_LOOSE = new RegExp(`${LOCAL}\\s?[@＠]\\s?${PROVIDER}(?![${WORDY}])(?:\\s?[.．][a-z]{2,})*` +
  `|${LOCAL}[@＠][a-z][a-z0-9-]{2,}(?![${WORDY}])` +
  `|${LOCAL}\\s(?:at\\s[a-z0-9-]{2,}(?:\\s(?:dot|punto)\\s[a-z]{2,})+|arroba\\s[a-z0-9-]{2,}(?:\\s?(?:\\sdot|\\spunto|\\.)\\s?[a-z]{2,})*)(?![${WORDY}])`, 'giu');

// Three forms of a link:
//   1. a scheme or "www.", and everything up to the next space or bracket (a pair of round ones
//      belongs to the link);
//   2. host.ending/path with any ending: a path after a host is a link whatever the ending, and
//      the whole of it goes, so no part of "maps.app.goo.gl/AbC" is left behind;
//   3. a bare host with a well-known ending. This list is short on purpose ("see you tmrw.ok"
//      must not become a link), and endings that are also everyday words (me, be, it, in, us,
//      es, co, de, to) count only in form 2: "youtu.be/abc", not "i.e.me".
const TLD = 'com|org|net|edu|gov|io|app|dev|info|tv|gg|ly|mx|ar|cl|jp|uk|fr|br|ca|au|kr|cn|ai|eu|ru|ch|nl|se|xyz|shop|club|link|site|online|page|cc|fm|social|blog|store|studio|biz|xn--[a-z0-9-]+';
const REST = `(?:\\([^\\s<>()]*\\)|[^\\s<>"'「」『』）)])`;
// Without a scheme, a path is not taken to run on into Japanese text or its punctuation.
const PATH = `[^\\s<>"'「」『』（）()、。！？\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}]`;
const HOST = `(?<![${WORDY}@.])(?:[a-z0-9-]{1,63}\\.)+`;
const LINK = new RegExp(
  `(?:[a-z][a-z0-9+.-]{1,20}:\\/\\/|www\\.)${REST}+` +
  `|${HOST}[a-z]{2,}(?::\\d{2,5})?\\/${PATH}+` +
  `|${HOST}(?:${TLD})(?![${WORDY}])(?::\\d{2,5})?(?:[/?#]${PATH}*)?`,
  'giu',
);
const TRAILING = /[.,;:!?。、！？…]+$/u;

// An account name, in these forms:
//   1. @name (also ＠). Something that is only a time or a number after the sign is not one: "see
//      you @ 5", "@7pm". "im @home" is masked: nothing tells it from an account called home.
//   2. the name of a network, then the name: "ig: leo_b", "my insta is leo.b_99", "LINE ID：leo".
//      After a colon any name counts; after "is", "es", は or a dash only one that looks like an account
//      (letters with a digit, a dot or an underscore), so "my insta is private" stays. So does "snap is
//      mayaxo": nothing says that this is a name. Right after some networks' names
//      the same holds without any sign between ("insta leo.b_99"), and right before them ("leo99 on snap").
//   3. a word with an underscore inside, wherever it stands ("im leo_b"), and Reddit's u/name.
//      Faces made of single letters (T_T, o_o) stay.
// WhatsApp writes a mention as an @ and a name, first and last, between two invisible marks. It is
// replaced before those marks go: without them nothing says where the name ends.
const MENTION = /[@＠]\u2068[^\u2069\n]{1,80}\u2069/gu;
const NAME = `[A-Za-z0-9_][A-Za-z0-9_.\\-]*[A-Za-z0-9_](?![${WORDY}])`;
const LIKE_ACCOUNT = `(?=[A-Za-z0-9_.\\-]*[0-9_.])(?![A-Za-z]+\\.(?:\\s|$))${NAME}`;
const WITH_LETTER = '(?=[A-Za-z0-9_.\\-]*[A-Za-z])';
const SHORTLIST = 'instagram|insta|ig|snapchat|snap|telegram|tg|tiktok|twitter|threads|discord|twitch|facebook|fb|steam|psn|venmo|onlyfans|bluesky|bsky|インスタ|ディスコード|カカオ';
const NETWORK = `(?:${SHORTLIST}|sc|line|kakaotalk|kakao|wechat|skype|reddit|bereal|whatsapp|xbox|spotify|cashapp|paypal|viber|mastodon|インスタグラム|ツイッター|ライン|ティックトック|スナチャ|フェイスブック)`;
const HANDLE_AT = new RegExp(`(?<![${WORDY}._])[@＠](?!\\d{1,2}(?:[:.]\\d{2})?\\s?(?:am|pm|h|時)?(?![A-Za-z0-9_]))(?!\\d+(?![A-Za-z0-9_.]))[\\p{Script=Latin}\\p{N}_][\\p{Script=Latin}\\p{N}_.\\-]*`, 'giu');
const HANDLE_NAMED = new RegExp(
  `((?<![${WORDY}])${NETWORK}(?:\\s?(?:の)?\\s?(?:id|user(?:name)?|account|name|handle|usuario|cuenta|アカウント|アカ|垢|ユーザー名))?\\s?)` +
  `(?:([:：=]\\s?["“'‘(（「]?)[@＠]?(?!https?:)${NAME}(?:#\\d{4})?|((?:is|es|was|->|は|が|→|👉|[-–(（])\\s?:?\\s?)[@＠]?${WITH_LETTER}${LIKE_ACCOUNT}(?:#\\d{4})?)`,
  'giu',
);
const HANDLE_AFTER = new RegExp(`((?<![${WORDY}])(?:${SHORTLIST})\\s)${WITH_LETTER}${LIKE_ACCOUNT}`, 'giu');
const HANDLE_BEFORE = new RegExp(`(?<![${WORDY}._])(?!\\d)${WITH_LETTER}${LIKE_ACCOUNT}(?=\\s(?:on|en|no|in)\\s(?:my\\s|mi\\s)?(?:${SHORTLIST})(?![${WORDY}]))`, 'giu');
const HANDLE_ID = new RegExp(`((?<![${WORDY}])(?:id|user(?:name)?|usuario|ユーザー名)\\s?(?:[:：=]|は)\\s?)[@＠]?${LIKE_ACCOUNT}(?:#\\d{4})?|(?<![${WORDY}._])[A-Za-z0-9_.]{2,32}#\\d{4}(?!\\d)`, 'giu');
const HANDLE_UNDERSCORE = new RegExp(`(?<![${WORDY}._@\\[])(?=[A-Za-z0-9_.]*[A-Za-z])(?=[A-Za-z0-9_.]*[A-Za-z0-9]{3})[A-Za-z0-9][A-Za-z0-9.]*_[A-Za-z0-9_.]*[A-Za-z0-9_]|(?<![${WORDY}._/])\\/?u\\/[A-Za-z0-9_-]{3,}`, 'gu');

/** Account names replaced; the network's own name stays, so the sentence can still be read. */
function maskHandles(text: string): string {
  return text
    .replace(HANDLE_NAMED, (_m, network: string, colon: string | undefined, verb: string | undefined) => `${network}${colon ?? verb ?? ''}${MASK_HANDLE}`)
    .replace(HANDLE_AFTER, (_m, before: string) => `${before}${MASK_HANDLE}`)
    .replace(HANDLE_BEFORE, MASK_HANDLE)
    .replace(HANDLE_ID, (_m, before: string | undefined) => `${before ?? ''}${MASK_HANDLE}`)
    .replace(HANDLE_AT, (m) => {
      const tail = /[.\-]+$/.exec(m)?.[0] ?? '';
      return MASK_HANDLE + tail;
    })
    .replace(HANDLE_UNDERSCORE, MASK_HANDLE);
}

function maskAddresses(text: string): string {
  return text.replace(EMAIL, MASK_EMAIL).replace(EMAIL_LOOSE, MASK_EMAIL).replace(LINK, (m) => MASK_LINK + (TRAILING.exec(m)?.[0] ?? ''));
}

// Digits of any script; between them spaces of any width, brackets, dashes, dots, the marks that
// chat apps use for bold and italic, and the frame of a "keycap" emoji (6️⃣1️⃣2️⃣). A number sent as groups
// under one another counts as one. Nine digits in a row are a number even inside a word
// ("tel612345678", the digits of an IBAN).
const DIGIT = '\\p{Nd}';
const BETWEEN = ' \\u00a0\\u2000-\\u200a\\u202f\\u205f\\u3000().（）\\-‐-―−ー－/·•*_|\\ufe0f\\u20e3';
const PHONE = new RegExp(
  `(?<![${WORDY}])[+＋]?[(（]?${DIGIT}(?:[${DIGIT}${BETWEEN}]|(?<=${DIGIT}{3})\\n(?=${DIGIT}{3})){5,}${DIGIT}(?:\\ufe0f?\\u20e3)?|${DIGIT}{9,}`, 'gu');
const DATE_LIKE = new RegExp(`^(?:${DIGIT}{4}[-/.]${DIGIT}{1,2}[-/.]${DIGIT}{1,2}|${DIGIT}{1,2}[-/.]${DIGIT}{1,2}[-/.]${DIGIT}{2,4})$`, 'u');
const countDigits = (s: string): number => s.replace(new RegExp(`[^${DIGIT}]`, 'gu'), '').length;

/** The text with e-mail addresses, links, account names and phone numbers replaced by fixed marks, and
 *  without invisible characters. Masking a masked text changes nothing. Never throws. */
export function maskPrivate(text: string): string {
  const out = maskAddresses(withoutHidden(text.replace(MENTION, MASK_HANDLE))).replace(PHONE, (m) => {
    // Seven digits or more. No upper limit: a card or an account number is longer than any
    // phone number and no less private.
    if (countDigits(m) < 7 || DATE_LIKE.test(m)) return m;
    return MASK_PHONE;
  });
  return maskHandles(out);
}

/** Does the text carry a link, an e-mail address or an account name (in any form maskPrivate
 *  would replace)?
 *  The checker asks this of a narrative: a report has no reason to send its reader anywhere. */
export function hasLinkOrAddress(text: string): boolean {
  const seen = withoutHidden(text);
  return text.search(MENTION) >= 0 || maskHandles(maskAddresses(seen)) !== seen;
}
