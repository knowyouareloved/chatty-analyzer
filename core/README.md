# @rumu/core

Chat parsing and statistics for RUMU, in TypeScript with no DOM: the same code runs in Node 22,
in a browser tab and in a Web Worker. Nothing in here can reach the network. The only runtime
dependency is `fflate` (reading a `.zip`).

```ts
import { readExport, parseChat, participants, computeStats, findSafetyFlags, buildExcerpts } from '@rumu/core';

const { text } = readExport(bytes, file.name);        // .txt, or the first .txt inside a .zip
const chat = parseChat(text);                          // WhatsApp iOS / Android, or LINE
if (!chat.dateOrderDecided) { /* ask, then parseChat(text, { dateOrder: 'mdy' }) */ }
const people = participants(chat.messages);            // most active first
const stats = computeStats(chat.messages, { me: people[1].name });
const flags = findSafetyFlags(chat.messages);          // read these before anything playful
const excerpts = buildExcerpts(chat.messages, stats);  // for the writer (section 2)
```

| Function | What it gives |
| --- | --- |
| `readExport(bytes, fileName, { maxTextBytes? })` | `{ text, entryName }`. Throws `ExportError` with `code`: `empty`, `not-text`, `zip-no-text`, `zip-unreadable`, `too-large` (the text, after unzipping, is over `maxTextBytes`; checked before anything is unpacked). |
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
- Safety flags in Japanese (`findSafetyFlags` only; the excerpts keep the reference's check).
- Date order inferred from the whole export; `linesRead` / `linesUnparsed`.

## LINE exports: not yet checked against a real export

The LINE parser (`src/line.ts`) was written from published descriptions of the format (LINE's
help pages and the open-source parsers `line-chat-parser` and `linelog2py`). The fixtures in
`tests/fixtures/line-*.txt` are synthetic. The variants it handles are listed at the top of
`src/line.ts`. When a real export disagrees, the real export is right: add it (anonymised) as
a fixture and fix the parser.

## Commands

```
npm test -w core         # unit, golden parity, property and hostile-input tests
npm run typecheck -w core
npm run bench -w core    # 100,000-message chats: parse + stats time and memory
```

Benchmark on the development machine (Node 22), one import of 100,000 messages: WhatsApp about
0.7 s (parse 0.25 s, stats 0.35 s), Japanese LINE about 0.9 s, about 23 MB kept. It runs in the
app's worker, so the page stays responsive throughout.

Browser support: the patterns use look-behind and Unicode property escapes, which need Safari
16.4 or newer (March 2023), and any current Chrome or Firefox.
