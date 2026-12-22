# RUMU section 2: bug patrol review

Worktree `(build machine)`, branch `s2-polish`, 24 commits on top of `0b08c61`.
Nothing pushed or merged. Every fix has a test that failed before it. File:line refer to the
tree after the fixes unless "before" is said.

Gates at the end: `npm run typecheck` 0 · `npm test` 0 (core 1,076, app 778, backend 389,
eval 311) · `npm run build` 0 · golden parity clean · `node app/tests/smoke.mjs` 18/18 ·
`npm run eval` 0 (no missed, no collateral).

## 1. The eight items the polish seat left

| # | Verdict | What was done |
| --- | --- | --- |
| 1 eval cannot reach a deployed Worker | Real | `eval/src/http.ts` takes an `origin`; `RUMU_EVAL_ORIGIN` (`eval/src/narrators.ts`, `evalOrigin`) must be an exact origin or the run stops before sending. The Worker is unchanged: a POST without an origin is still refused. Documented in eval/README.md and docs/BACKEND.md, with the second thing a real run hits: the default 5/hour limit stops it at chat 6. |
| 2 context lines labelled "serious topic" | Real | New `why: 'context'` (`core/src/narrative.ts` `ExcerptWhy`, `EXCERPT_WHYS`). `core/src/request.ts`: a neighbour is `safety` only if it raises a flag itself; `safety` and `context` share one quota. Mirrored in the prompt (3 languages), backend `EXCERPT_REASONS` (a test holds it to the core's list), `consent.why.context` in PRODUCT.md and the generated copy, the consent screen, core/README. A stored agreement for a chat with such lines no longer matches, so the app asks again: intended. |
| 3 count-1 words as "most used" | Real | `app/src/report/words.ts` `WORD_MIN_COUNT = 2`; a person with none gets the existing `words.none`. PRODUCT.md 8.8 says so. |
| 4 `niceAxis(24)` = 40 | Real | 1.5 added to the steps (`app/src/charts/scale.ts`): 24 → 30, as DESIGN's own `niceMax` gives. Property test: the tallest bar is never under 60% of the axis. |
| 5 banner covers the back arrow | Real, and worse for the "new version" notice, which never leaves | `.update` sits below the top bar (`app/src/app.css`). The smoke test checks that a press on the arrow reaches the arrow. |
| 6 eval safety scores | `wrong-shape` 4/14 is right (4 chats need no safety section and get none). `joke-in-safety` was 10/14 and wrong: a section with a joke removed and the rest kept scored `ok` | New verdict `not-sober` (`eval/src/score.ts`); the mode now scores 0/14. README explains both rows. |
| 7 mockup weekday count | Real | The tool counted every message under a sentence that says "Text messages". Now text only, and it throws if its total is not the stats' text total. Three rhythm mockups rebuilt. |
| 8 screenshot shows 127.0.0.1 | Real | Retaken on a build with `https://api.rumu.example` (same size, 780×1688). The script is not in the repo. |

## 2. Findings from the hunt

**F1. High. A report still being written survives "delete everything".**
Repro: agree, and while "sending" go to Settings → delete everything. When the answer arrives
the runner stores a narrative record, which carries the request with up to 60 messages, in the
database that was just emptied. Same for deleting the one chat, and for taking the agreement
back (the request it started ran on and its report appeared).
Cause: `runner.ts` knew nothing of deletion; `saveNarrative` put the record without looking
for its chat. Fix: `saveNarrativeForChat` / `saveConsentForChat` write only if the chat exists,
in one transaction (`app/src/storage/narratives.ts:30`, `consents.ts`); `Runner.forget(chatId?)`
aborts and makes the run inert (`runner.ts:148`); Settings, Chats and Who call it. Checked in
three engines: stores empty 7 s after the delete.

**F2. Medium. Changing "which one is you" during a request** stored a report that calls the
wrong person "you" (answerWho deleted the old report, the late one arrived after). Fixed by
the same `forget` in `Who.tsx`.

**F3. Medium. Time limit and Stop ended when the headers arrived.** A server that answers 200
and stalls the body was waited for without end, and Stop did nothing, leaving the chat in
"sending". Cause: `timed()` cleared its timer and listener after `fetch` resolved. Fix:
`app/src/narrator/client.ts:112` holds both through the body read.

**F4. High. Masking missed whole classes** (`core/src/mask.ts`):
- anything glued to Japanese text: `電話は09012345678です`, `ここ見てexample.jp/abcね`,
  `サイトはexample.co.jpです` went out unmasked (the look-behind refused any letter, kana included);
- `maps.app.goo.gl/AbC` became `[link].goo.gl/AbC`: the identifying part stayed;
- hosts with a path and an unlisted ending (`photos.example/lake`, `foo.xyz/secret`), and bare
  `.ai .eu .ru .ch .nl`;
- 16 digits and more (`4111 1111 1111 1111`, an IBAN's digits): the 15-digit ceiling let card
  numbers through;
- `メールはleo@example.jpです` was masked, but took the whole sentence with it.
Fixed with 19 new cases. Still open: see owner decision 1 (handles).

**F5. High. The checker kept what it should refuse** (`core/src/check.ts`, `numbers.ts`;
`tests/check-evasion.test.ts`, 99 cases). With a true 11,739 or a true 5 claimed, all of these passed:
- magnitude: `11,739k`, `11,739万` (also as a headline), `5 billion`, `5bn`, `5 lakh`, `5 万`,
  `5M`, `5 grand`, `0.0M`; and `5%` for five minutes;
- two true numbers joined: `5` + soft hyphen / ZWJ / ZWNJ / variation selector / hair space /
  tag / Hangul filler + `67` reads 567; `5,67`; `5 067`; `5oo`;
- words: "half of them yours", "sent double", "a third of", "la mitad de", 半分, 倍;
- quotation marks it did not see: single marks, ‹›, ｢｣, 〈〉, 《》, full-width, backticks, a curly
  mark closed by a straight one, a line break or 400+ characters inside, a mark never closed;
  and two scraps (`"i am" "angry"` out of "i am not angry");
- a link or address in a paragraph or headline ("see evil.example/login");
- laughter in a safety paragraph: `(^_^)`, `lolol`, `heh`, `¯\_(ツ)_/¯`.
Fix: readings follow the report's language (English/Japanese one convention, Spanish both);
`SCALE`, `PERCENT`, `PARTS` (numbers.ts:55, 66, 183); `JOINED_DIGITS`, `LOOKALIKE`,
`quotedSpans`, `hasLinkOrAddress` (check.ts:50, 55, 192, 296). Prompt rules 4, 6, 7 and
core/README say the same. Two earlier decisions were kept, not overturned: "half the time",
"the double-texting", a bare "la mitad" / "el doble", and one word in single marks ('fine') still pass.
Side effect: the eval's `wrong-language-text` fake wrote Spanish-grouped numbers in a report
that claims English, and was now caught on one chat; it keeps the claimed language's digits.

**F6. Low. The owner could not tell which setting is missing.** config.ts promised the name;
nothing reported it. The log line now has `settings: [names]` (never values), BACKEND.md step 5.

## 3. Attacked and found solid

- **Privacy flow, 3 engines, 360 px, dark, keyboard only (52/52 checks, scratch script):** deep
  links to consent/narrative before first run and after; reload and back/forward on consent and
  after agreeing; names switched and switched back by arrow keys; Stop mid-request; exactly one
  POST per agreement, body as previewed; no other origin; `timeout` and `not_saved` read well,
  fit, keep focus on the heading and show no unchecked text. Retry after an error re-reads the
  agreement and sends only the same text (existing tests). The service worker touches no POST
  and no other origin. CSP of a built page: `connect-src 'self' <backend origin>` exactly; path,
  trailing slash, upper-case host and port all reduce to the origin; credentials, query, `*`
  are refused at build.
- **Stats sent:** no words, no names unless chosen, emoji only (existing tests; re-read sent.ts).
- **Checker paths:** `__proto__`, `constructor`, negative/`01`/`1e1`/`length` indexes, 200-step
  paths, non-finite and object values, `of`/`by` wrong in every position: all refused, none throws.
- **Narrative rendering:** React text nodes only; the two `dangerouslySetInnerHTML` are the
  app's own icons.
- **Backend (43 new tests in `backend/tests/attack.test.ts`, all pass without a code change):**
  18 ways of not being a valid narrative request reach neither ledger nor model; parallel
  requests cannot pass the hourly limit or the daily cap; client-written headers do not change
  identity; a never-ending body is cut at the limit; failed upstream costs nothing but counts as
  an attempt; lost or unreadable answers are counted at worst; 12 ways of getting text echoed
  into an answer or the log fail; CORS for allowed, disallowed, `null` and missing origins;
  refusal → 422 `refused`, truncation → 502.
- **Report screens:** 9 odd chats (one person silent, one day, two messages, 10 years, only
  media, Arabic/80-character names, Japanese, a 5-year gap) × with and without `derived` × 3
  languages × 5 screens = 270 renders: no crash, no NaN/undefined in text or SVG; descriptions
  matched their tables where read by hand (about 12 screens). Migration 1→3 and erase have tests.

## 4. Not fixed: owner decisions and known limits

1. **Handles (`@leo.brandt`, `ig: leo_b`) are not masked.** The contract names phones, e-mails
   and links only. Masking them needs a fourth mark, `[handle]`, through core, copy ×3, app and prompt.
2. **Selective quotation** ("I hate you" out of "I never said I hate you") passes; no length
   rule can stop it. The app shows the whole message under the paragraph. In core/README.
3. **A true number said to count something else** ("11,739 messages a day"), and a number
   equal to part of a claimed date used as a count: not checkable mechanically. In core/README.
4. **Number forms still unread:** ordinals in words, hiragana and formal numerals (ごひゃく, 伍佰),
   Roman numerals.
5. **Out-of-order timestamps** (a phone that changed time zone) can give a negative reply
   median. The core matches the Python reference here, so it was left.
6. **Two tabs:** "which one is you" changed in tab B while tab A sends: A's report is stored
   for the old answer. Only the same tab is covered by F2.
7. **`anthropic-version` default `2026-10-21`** and the `output_config` shape could not be
   checked offline; they are already on the first-deploy list in BACKEND.md.
8. `24.05.2025 18:30` is masked as `[phone]:30` (over-masking, not a leak). `ja` list rows read
   "34 回数" to a screen reader (DESIGN's copy).
9. New rules can refuse honest prose: "5 o'clock" without a space, "rock 'n' roll", an England
   flag emoji between digits, "5 grand gestures". Watch `rejected` on the first real-model eval.
