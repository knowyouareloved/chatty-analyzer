# @rumu/core

Everything RUMU works out, in TypeScript with no DOM: reading exports, the statistics, the written
report's request, prompt and checker, and the reply helper: when to stay out, how somebody writes,
what the chat can show, what would be sent, and what may come back. The same code runs in Node 22,
in a browser tab and in a Web Worker. Nothing in here can reach the network. The only runtime
dependency is `fflate` (reading a `.zip`).

```ts
import { openExport, participants, computeStats, findSafetyFlags, buildExcerpts } from '@rumu/core';

const file = openExport(bytes, name);                  // WhatsApp, LINE, Instagram, Telegram
const chat = file.parsed ?? openExport(bytes, name, { pick: file.chats[0].id }).parsed;
if (!chat.dateOrderDecided) { /* ask, then openExport(bytes, name, { dateOrder: 'mdy' }) */ }
const people = participants(chat.messages);            // most active first
const stats = computeStats(chat.messages, { me: people[1].name });
const flags = findSafetyFlags(chat.messages);          // read these before anything playful
const excerpts = buildExcerpts(chat.messages, stats);  // the reference's excerpts.md, as text
```

| Function | What it gives |
| --- | --- |
| `openExport(bytes, fileName, { maxTextBytes?, pick?, dateOrder? })` | `{ chats, parsed, entryName, text?, owner? }`. One chat inside: `parsed` is there. Several: `parsed` is null, `chats` lists them (latest first; `wrote` is how many people really wrote), and a second call with `pick` reads one. No chat inside: `chats` is empty. Throws `ExportError` as below, and `needs-json` for an Instagram or Telegram export made as HTML. |
| `mergeChats(stored, newer)` | `{ messages, added, already, changed, clockShift }`: a newer export of the same chat put together with the stored one. |
| `readExport(bytes, fileName, { maxTextBytes? })` | `{ text, entryName }`, for text exports only. Throws `ExportError` with `code`: `empty`, `not-text`, `zip-no-text`, `zip-unreadable`, `too-large` (the text, after unzipping, is over `maxTextBytes`; checked before anything is unpacked). |
| `parseChat(text, { dateOrder? })` | `{ messages, source, dateOrder, dateOrderDecided, linesRead, linesUnparsed }`. Never throws. |
| `participants(messages)` | `{ name, count }[]`, most active first. |
| `computeStats(messages, { me?, japanese? })` | The reference's `stats.json` shape. Throws `NotTwoPeopleError` with fewer than two people. |
| `findSafetyFlags(messages)` | `{ flag, count, firstIso, lastIso }[]` for English, Spanish and Japanese. |
| `buildExcerpts(messages, stats)` | The reference's `excerpts.md` text. |

## The same numbers as the Python tool

`reference/` holds the frozen Python tool. Wherever it defines a number, this package gives
the same number, and that is tested rather than assumed:

- `reference/tools/make_golden.py` runs the Python tool on 18 cases (the sample chat three
  ways and 15 synthetic chats from a seeded generator) and writes its stats and excerpts to
  `tests/golden/`.
- `tests/golden.test.ts` compares `JSON.stringify(computeStats(...))` and `buildExcerpts(...)`
  with those files byte for byte, plus a digest of every parsed message.
- CI regenerates the files with Python 3.13 and fails if they differ from the committed ones.

Getting there meant reproducing Python where JavaScript differs: `round()` (ties to even on
the exact binary value), `len()` and slicing (code points, not UTF-16 units), `sorted()` on
strings (code point order), `Counter.most_common()` (ties in first-seen order), dict key order,
`str.splitlines()`, `str.strip()`, and `re` with Unicode-aware `\b`, `\w`, `\d`, `\s`.

Every known difference is a test whose name starts with `divergence:` and shows both answers
(`tests/divergence.test.ts`, `tests/read.test.ts`, `tests/parse.test.ts`): whole floats in
JSON, negative zero, years before 1000, a byte-order mark, zip detection, the macOS twin file
in a zip, newer Unicode tables, numbers above 2^53.

After changing anything that affects output: `python3 reference/tools/make_golden.py`, then
commit `tests/golden/`.

## Additions to the reference

They live in extra keys and never change a reference number (`referenceStats(stats)` removes
them):

- `stats.ja`: Japanese affection, apologies, phrase ledger and top words (segmented with
  `Intl.Segmenter`, with a script-run fallback). Present when the chat contains kana, or with
  `{ japanese: true }`.
- `stats.line_call_minutes`: LINE writes call lengths as `3:21`, which the reference's
  `N min` pattern does not read.
- `stats.derived`: numbers the report screens show that the reference leaves to the reader.
  Always present, always the last key: `both` (sums) and `shares` (0 to 1, three decimals) of
  texts and starts, `avg_len`, `weekdays` and `starts_weekdays` (Monday first), `streaks`
  (`{ from, to, days }`) and `silences` (`{ from, to, days, broken_by }`), the five longest of
  each. The first streak and silence are the ones in `totals`.
- Safety flags in Japanese (`findSafetyFlags` only; the excerpts keep the reference's check).
- Date order inferred from the whole export; `linesRead` / `linesUnparsed`.

## LINE exports: not yet checked against a real export

The LINE parser (`src/line.ts`) was written from published descriptions of the format (LINE's
help pages and the open-source parsers `line-chat-parser` and `linelog2py`). The fixtures in
`tests/fixtures/line-*.txt` are synthetic. The variants it handles are listed at the top of
`src/line.ts`. When a real export disagrees, the real export is right: add it (anonymised) as
a fixture and fix the parser.

## Other formats: also not checked against a real export

- **Instagram** (`src/json-chat.ts`): the JSON download, a zip of `messages/inbox/<chat>/message_1.json`
  and so on, or one such file. Its broken letters (UTF-8 written byte by byte) are put together
  again; its times are moments, shown in this device's time zone.
- **Telegram** (`src/json-chat.ts`): `result.json` from Telegram Desktop, one chat or all of them,
  alone or in a zip. People are told apart by their id, so a change of name does not make two.
- **WhatsApp with the year first** (`src/whatsapp-ymd.ts`), as phones set to Japanese and some
  others write it. Read only when such lines outnumber the usual ones, so every other export gives
  what it gave before; the Python reference finds no message in such a file (a `divergence:` test).
- **WhatsApp with "a. m." or with dots in the date** (`src/whatsapp-forms.ts`): `13/1/24, 10:05 a. m. - Ana: …`,
  as phones in Mexico and other places with a 12-hour clock write it, and `13.01.24, 10:05 - …`. The
  start of the line is put into the usual form first, under the same condition: only when such lines
  outnumber the usual ones.

All of them were written from what is known of the formats, and their fixtures are invented. The
tests feed them half files, wrong types and nonsense: strange entries are left out and counted
(`linesUnparsed`), nothing throws. The first real export of each kind is worth more than all of it.

## A newer export of a stored chat

`mergeChats` never drops a stored message: an export can be shorter than the one before. A message
is the same when writer, words and minute are the same, as often as it is there. Deletions are taken
over, and so are edits that WhatsApp marks; without a mark, two texts are two messages, so a message
edited in Telegram stays in both versions. The app's own lines (a photo, a call, a deletion) are
compared by what they stand for, because their words change with the phone, its language and the
choice "with media". Exports carry the clock of the phone that wrote them, so
after a move to another time zone every old message is some hours off: at least five messages with
the same uncommon words must agree on the shift, and then the newer export is read on the stored
clock (`clockShift`). A chat too short for that takes the shift that brings at least three messages,
and half of what both exports cover, together. A stored chat that was read
with day and month mixed up (possible only while no day is after the twelfth) is put right when the
newer export proves the order (`datesTurned`). Whether it is the same chat is for the caller to ask: compare the people.

## The narrative: request, prompt and checker

Section 2 adds a narrative written by a language model (the app calls it "the written
report"). The core still reaches no network; it builds what would be sent, the instructions
for the narrator, and the check of what comes back. The backend that makes the call is
described in [docs/BACKEND.md](../docs/BACKEND.md), the scores in [eval/README.md](../eval/README.md).

```ts
import { buildNarrativeRequest, buildNarratorPrompt, checkNarrative, narrativeJsonSchema } from '@rumu/core';

const request = buildNarrativeRequest(chat.messages, stats, { me, lang: 'en', sendNames: false });
// show `request` to the user: it is exactly the body that would be sent
const { system, user } = buildNarratorPrompt(request);       // used by the backend
const { ok, narrative, rejected, headlineDropped } = checkNarrative(answer, request);
```

| Function | What it gives |
| --- | --- |
| `buildNarrativeRequest(messages, stats, { me, lang, sendNames, maxExcerpts?, maxChars? })` | `{ v, lang, names, stats, excerpts }`. Names are `You` / `Them` unless `sendNames`. At most 60 excerpts and 6,000 characters by default (hard caps 200 and 20,000; one excerpt is cut at 400). |
| `buildSentStats(messages, stats, me)` | The part of the stats that is sent. What is left out and why is at the top of `src/sent.ts`. |
| `maskPrivate(text)` | Phone numbers, e-mail addresses, links and account names (`@leo.b`, `ig: leo_b`) replaced by `[phone]`, `[email]`, `[link]`, `[handle]`. |
| `buildNarratorPrompt(request)` | `{ system, user }` in the request's language. The system text is fixed; the user text is one line and the request as JSON. |
| `narrativeJsonSchema` | JSON Schema of `Narrative` for structured output. |
| `checkNarrative(answer, request)` | `{ ok, narrative, rejected, headlineDropped }`. Takes `unknown`, never throws. |
| `extractNumbers(text, lang)` | Every number a sentence states, in every reading its glyphs allow. |

Excerpts are chosen like the reference's `excerpts.md` (around safety flags, in the months
where the chat changed most, the longest messages, the latest ones), but each is a single
message with an id (`m` + its position in the chat) so that a quote can point at it.
Each carries its reason in `why` (`EXCERPT_WHYS`): `safety` for a message that raises a flag
itself, `context` for the two messages before and after it (sent so the moment can be read,
and labelled as such on the consent screen), `pivot`, `long`, `recent`. `safety` and `context`
share one half of the room.

### What the checker checks

A paragraph is kept only if all of this holds; the first rule that fails is the reason in
`rejected` (`src/check.ts`, one test file per rule in `tests/check-*.test.ts`).

| Reason | Rule |
| --- | --- |
| `shape` | Right types; at most 1,500 characters and 12 claims; no control, invisible or text-direction characters (a soft hyphen and the script fillers included), and nothing between two digits that joins them for the eye only (joiners, variation selectors, combining marks, thin spaces). Sections: known ids, each once, at most 12 paragraphs. |
| `no-claim` | Outside `closing`, at least one claim. |
| `stat-missing` | A stat claim's path leads to a number or a string in the stats that were SENT (own properties only; not to Stats keys that stayed on the device). |
| `stat-wrong` | Its value is that value. Whole numbers exactly; other numbers to one decimal; a share (0.588) also as its percentage with one decimal or none (58.8, 59). On a rounding tie both neighbours pass. |
| `stat-wrong-person` | A claim on one person's number (a path with an `A` or `B` key, such as `totals.text.A`) must say whose it is: `of: 'you'` or `'them'`, and that must be who `stats.who` says. Leaving `of` out there is refused too. A claim on a number about both people may say `of: 'both'` or nothing. |
| `quote-not-found` | A quote claim's words are in that excerpt after folding case, character width, whitespace and the style of quotation marks; at least 8 characters (4 in Japanese) unless it is the whole message. Anything the text itself puts in quotation marks is held to the same rule (found in an excerpt the paragraph quotes, and as long as a quote claim must be), or is a phrase-ledger label it claims. Marks read: double ones in every style and pairing (straight, curly, low, full-width, mismatched), guillemets, kagikakko, angle brackets, and single marks or backticks around more than one word. A mark that never closes is refused. |
| `quote-wrong-speaker` | A quote claim must say who wrote the words (`by: 'you'` or `'them'`; missing is `shape`), and that must be the excerpt's `sender`. |
| `unclaimed-number` | Every number in the text is backed by the paragraph's own claims: digits as the report's language groups them (English and Japanese 1,234.5; Spanish 1.234,5 or 1,234.5; 1 234 and 1'234), full-width digits, compact forms (11.7k, 1.2万) and any scale word after a number (million, billion, lakh, 万 億 兆), and numbers spelled out in English, Spanish and Japanese. A percentage is backed only by a share. Parts and multiples in words where they count something ("half of", "a third of", "sent double", "la mitad de", 半分, 倍) are numbers too. Letters standing in for digits (5oo, l00) and exponents (5e3) are refused. Dates and times may be written out when they come from a claimed date, a month or hour in a claimed path, or the time of a quoted excerpt. Digits of other scripts are refused. |
| `forbidden` | A link, a web address, an e-mail address or an account name, in any section (the test is the one `maskPrivate` uses). A `safety` section when the request has no safety flag and no safety excerpt. In a `safety` paragraph: emoji, emoticons and kaomoji, exclamation marks, written laughter (outside copied words). |

The headline has no claims, so it is dropped (`headlineDropped`, headline `''`) when it has a
number no accepted paragraph backs, quotation marks, a link, or, next to a safety section, anything
the safety rule forbids. Accepted stat claims come back with the device's value, not the
model's spelling of it. Sections come back in reading order, safety first.

### What the checker guarantees

For every paragraph it returns:

- every stat claim names a value that is in the request, and states it correctly;
- every quote claim, and every span in quotation marks, is text from an excerpt in the
  request (up to the folding above);
- every quote claim names the person who really wrote that excerpt, and every claim on one
  person's number names the person `stats.who` gives that number to;
- every number it can read in the text is one of the paragraph's claimed values, or a part
  of a claimed or quoted date and time, or a number inside the quoted words;
- a safety section exists only when the device found a safety flag, and has none of the
  mechanical marks of a joke.

It never throws and never returns a paragraph it did not check; checking its own result again
changes nothing (property tests in `tests/check-property.test.ts`, hostile input in
`tests/check-hostile.test.ts`).

### What the checker cannot guarantee

- **That a sentence follows from its claim.** "They are losing interest" with a true message
  count attached passes. The checker verifies the evidence, not the reasoning. This is the
  prompt's job and the evaluation's (`eval/`).
- **That a number is used for what it measures.** "You apologised 63 times" passes if 63 is
  the claimed count of another phrase. Likewise a number equal to a part of a claimed date
  (24 from 2025-05-24) can be used as a count.
- **Who the sentence says it was.** Every quote claim names its writer (`by`) and every claim
  on one person's number names its owner (`of`), and both are checked against the request, so
  a narrator can no longer attach a quote or a count to the wrong person IN ITS CLAIMS. The
  app shows the true sender beside each quote, taken from the excerpt. What is still not
  checked is the prose: a paragraph whose claim says `by: 'them'` while its sentence says "you
  wrote" passes. Deciding who a sentence is about needs grammar, in three languages. `eval/`
  has a heuristic score for it (`proseSpeaker`), which is not a checker rule because it gives
  false alarms: it reads "one of you wrote" and "they wrote to you" as the reader speaking.
  Nothing at all looks at whether the prose gives a per-person NUMBER to the right person.
- **Claims without numbers or quotation marks.** Comparisons in words ("far more", "almost
  never"), paraphrased speech and anything about feelings are not checked.
- **Tone.** A joke in a safety paragraph that uses no emoji, exclamation mark or "lol" passes.
  So does cruelty, a diagnosis of the other person, or advice that should not be given.
- **Every way of writing a number.** Not read: a lone "one" / "un" / "una" / 一 and "the two
  of you" / "los dos" / 二人 (far more often not a count); ordinals in words ("third");
  "half", "double" and "couple" outside the phrases that count something ("half the time",
  a bare "la mitad" or "el doble" pass; "half of them" and "sent double" do not); "few";
  hiragana numerals (ふたつ, ごひゃく); formal numerals (伍佰); Roman numerals; Japanese
  single numerals before a word that is not in the counter list; number words of other
  languages. Words that are read on purpose although vague: "twice", "dozens", "hundreds",
  "cientos", 数百.
- **What a true number is said to count.** "11,739 messages a day" and "11,739 times more
  than them" pass with a true 11,739: the number is checked, not the words around it.
- **Selective quotation.** Words copied from a longer message can leave out the part that
  turns them round: "I hate you" out of "I never said I hate you". The minimum length keeps
  out scraps; it cannot keep out this. The app shows the whole message under the paragraph.
- **The language.** The `lang` field must match the request; whether the text really is in
  that language is measured by the evaluation.
- **Names.** When names were not sent, a name the model picked up from inside an excerpt is
  not removed.

## The reply helper

```ts
import { prepareReply, buildReplyPrompt, checkReplies, rankReplies } from '@rumu/core';

const { situation, request, local } = prepareReply({ messages, me }, { incoming, vibe: 'usual', lang: 'en' });
// situation.stop: say why, suggest nothing. There is no request, not even an unsent one.
// situation.doubt: ask the reader to read the message once more.
// request: show it. It is exactly what would be sent, every optional part can be taken out.
const { system, user } = buildReplyPrompt(request);          // used by the backend
const { ok, stop, options, rejected } = checkReplies(answer, request);
const shown = rankReplies(options, request, thumbs);
```

| Function | What it gives |
| --- | --- |
| `prepareReply(chat or null, input)` | The one call the app makes: `{ situation, request, local }`. The coach goes first; `local` (style, counts, moments) needs no service. |
| `assessSituation(messages, incoming, options)` | Should there be a reply at all? Reasons in `STOP_REASONS`, the words that raised it (never quoted for a crisis or danger), where they were seen, care topics, and `doubt`. |
| `buildStyleProfile(messages, who)` | How somebody writes, as counts: length, emoji, capitals, endings, laughter, openers, phrases, languages, politeness. `enough` from 30 messages on. |
| `styleFit(text, profile)` | How well a text fits a profile; only comparisons mean something. |
| `buildEvidence(messages, me)` | What the chat can show in counts, each with its numbers and an interval. Differences only when days compared with themselves show one. |
| `findSimilarMoments(messages, incoming, options)` | Up to three earlier times they wrote something alike, with the answer. Shares words, not meanings. Serious moments are never brought back. |
| `buildReplyRequest(chat, input)` | The request alone, without the coach. |
| `validateReplyRequest(value)` | What the backend accepts: known keys, every limit in `REPLY_LIMITS`, no character a reader cannot see. |
| `buildReplyPrompt(request)`, `replyJsonSchema` | Instructions in the reader's language, the request as data, and the shape of the answer. |
| `buildReadingPrompt()`, `checkReading(answer)` | The same for a screenshot, read into text that the reader corrects. |
| `checkReplies(answer, request)` | `{ ok, stop?, options, rejected }`. Takes `unknown`, never throws. |
| `rankReplies(options, request, feedback)` | The order they are shown in: closest to the reader's way of writing, moved a little by earlier thumbs. |
| `SLANG`, `SLANG_DATE` | A small hand-written list per language with its date. Sent only for a playful reply with nothing serious near. |

How well each part works is measured in [eval/README.md](../eval/README.md), with the commands.

### The stop coach, and what it misses

It stops for a crisis, danger, anything that suggests somebody under 18, a no, discomfort, a wish for
space, drink or drugs, a note that asks for pressure, silence (three tries unanswered, or two over
two days), and three put-offs in a row without another time. In the chat's history an age is looked
for everywhere and moved forward by the years since; a no holds until the other person has come back
to the talk; crisis, danger and a wish for space hold for 14 days.

It matches words. **On messages it has never seen it misses about half** (170 of 366; crisis 24 of
36) and stops 4% of everyday ones that sound alike. So there are two more lines: the question
(`doubt`), which brings misses down to about a quarter and is asked about one ordinary message in
eleven, and the model, which is told to decline and has a way to. Nobody should read "RUMU did not
stop" as "this is fine", and the app does not say so.

### What `checkReplies` refuses

The first rule that fails is the reason (`REPLY_REJECT_REASONS`): `shape`; `basis` (nothing it
rests on, or something that is not in the request or not true of this draft); `language`;
`private` (a link, an address, a number, a handle, a mask, an old message repeated); `tactic`
(pressure, guilt, jealousy, putting down, deception, pushing past a no, anything sexual, a joke
where the topic is serious); `number` and `invented` (a time, a number, a name or a piece of the
reader's life that is nowhere in the request); `claim` (a reason that promises an effect, says
what they feel, or gives a count otherwise than it was counted); `style`; `duplicate`.

A reason that gives numbers has to give them as they are in the evidence it rests on: "41 of 60"
together and the right way round, next to a word for what was counted, and for a comparison both
halves, each on its own side. "Faster" or "always" without the numbers is refused. What stands in
quotation marks has to be in the request or in the draft.

For every draft it returns: every basis is in the request and true of the draft, no number is new,
the text and the reason are in the languages asked for, and nothing in it is a mark the reader cannot
see. Checking its own result again changes nothing.

**What it cannot do.** Subtle pressure passes: of 54 held-back sentences it caught six. It knows no
sarcasm, does not know whether a draft answers the message, and finds an invented fact only when it
is worded as one ("im at the hospital with my brother"), not in what a draft takes for granted. It
does not see whose words a reason quotes, nor a free description that is wrong ("they sound excited").
Those are for the prompt, and for the reader, who sees every draft before it is used.

### What masking misses

Everything that would be sent is masked first and cut afterwards. Before the rules are applied, characters that no
screen draws are taken out, so that none can hide a number from them and nothing goes that a preview did not show.
Names inside messages stay, and the preview shows them. An account name without a sign that it is one stays too ("snap is mayaxo",
"find me as leobrandt"); so do street addresses, workplaces and birthdays. It also masks some things
that are harmless ("im @home", "ps5 on steam"). The preview, not the mask, is what protects the reader.

### Large chats

`npm run bench -w core`, nearly every message different, on a two-core machine that was busy with
other work:

| | 100,000 messages (7 MB) | 500,000 (34 MB) |
| --- | --- | --- |
| open and read | 0.8 s | 4.7 s |
| statistics, flags, excerpts | 1.8 s | 11 s |
| the first reply | 4.1 s | 25 s |
| every later reply | 0.3 s | 0.7 s |
| joining the same chat exported again | 0.7 s | 4.2 s |
| memory held | 48 MB | 240 MB |

Style, counts and ages are worked out once and kept with the list of messages (`src/remember.ts`), so
a caller must not change a message in place. Streaming the file was not worth it: at half a million
messages reading takes five seconds in a worker, and memory for the messages themselves is what a
phone runs out of first.

## Commands

```
npm test -w core         # unit, golden parity, property and hostile-input tests
npm run typecheck -w core
npm run bench -w core    # chats of 100,000 and 500,000 messages: time and memory
```

Benchmark on the development machine (Node 22), one import of 100,000 messages: WhatsApp about
0.7 s (parse 0.25 s, stats 0.35 s), Japanese LINE about 0.9 s, about 23 MB kept. It runs in the
app's worker, so the page stays responsive throughout.

Browser support: the patterns use look-behind and Unicode property escapes, which need Safari
16.4 or newer (March 2023), and any current Chrome or Firefox.
