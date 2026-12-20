# RUMU section 1: independent review

Reviewer branch `s1-review` (worktree `/home/claude/rumu-review`), 16 commits on top of the
`rumu-section-1` it was cut from. I did not write the section; I attacked it, fixed what I
found with a test that fails before each fix, and left what needs the owner's decision.

**Gates at the end, from the worktree root:** `npm run typecheck` clean · `npm test` 384 core +
427 app tests pass · `npm run build` builds · `node app/tests/smoke.mjs` 12/12 runs in Chromium,
Firefox and WebKit. `npm run copy -w app` and `python3 reference/tools/make_golden.py` leave the
tree unchanged. The review server on port 8941 is stopped.

Not touched: `README.md`, `docs/ARCHITECTURE.md`, `reference/`. (`rumu-section-1` has moved on
by the lead's three docs commits since this branch was cut; nothing here conflicts with them.)

---

## 1. Findings that were fixed

Severity: **high** = a wrong number on screen or a broken promise; **medium** = wrong on
plausible input, or a build that fails; **low** = polish a careful reader notices.

| # | Sev | What | Commit | Test that fails before the fix |
|---|-----|------|--------|-------------------------------|
| 1 | high | A hostile name changes a number on the overview | `3614b00` | `HeadlineTiles.test.tsx` "hostile name" |
| 2 | high | A LINE message line that starts with a date opens a new day | `53865fe` | `line.test.ts` "only a real weekday name", "keeps the day" |
| 3 | medium | The 64 MB limit did not apply to what a zip unpacks to | `ec07b3b`, `e338e4c` | `read.test.ts` "unpacks to far more", `real-core.test.ts` "refuses it as too large" |
| 4 | medium | Japanese safety flags fire on everyday sentences | `29b1e86` | `safety.test.ts` "ordinary sentences found in review" |
| 5 | medium | GitHub Pages deploy would fail on GitHub | `56171e1` | `app/build/workflows.test.ts` |
| 6 | medium | A second tab keeps showing chats after delete-everything in the first | `5606e22` | `storage/index.test.ts` "another tab deleted everything"; smoke step (failed 4/4 on the old build) |
| 7 | low | "1 days", "1 días", "1 lines", "1 messages" | `678fd7d` | `HeadlineTiles`, `Who`, `charts` tests "exactly one" |
| 8 | low | Japanese phrase ledger counts ごめんください, 起こってる, 話しあいたい | `f25d1d9` | `ja.test.ts` "look-alikes found in review" |
| 9 | low | LINE: any text ending in "unsent a message." is a deleted message; `[Photos]` is text | `53865fe` | `line.test.ts` "does not call a sentence…", "plural placeholders" |
| 10 | low | "2 messages · 13 Jan 2024 – 13 Jan 2024" | `2f67f41` | `Chats`, `SafetyCard`, `Overview` tests "one day" |
| 11 | hardening | No content security policy | `003b29d` | `static-files.test.ts`; smoke probe expects `connect-src` |
| 12 | quality | Dead code and a duplicated helper | `8793d46`, `a0b1e61` | (removal; `split.test.ts` for the shared helper) |
| 13 | quality | Three tests that could not fail | `28924e3`, `b170920`, `35ab327` | mutation runs, see section 3 |

### 1. A hostile name changes a number (high)
- **Reproduce:** a chat where the other person's WhatsApp name starts with U+202E
  (right-to-left override), e.g. `[13/01/2024, 10:00:00] \u202eAna: hi`. The share legend drew
  **"%76 anA"** for a 67% share (screenshot `/tmp/rumu-review/shots/61-rlo-overview.png`).
  Separately, a name containing `$&` printed `{name} … 48% "q" 48%` (screenshot `S2.png`).
- **Cause:** `app/src/overview/HeadlineTiles.tsx:30` filled the template with chained
  `String.replace(…, name)`, which reads `$&`, `$'`, `$1` in the replacement as patterns; and
  names went into sentences without bidi isolation, so an override ran on into the number.
- **Fix:** `fill()` with values as they are, and `isolate(name)` (U+2068 … U+2069) wherever a
  name sits inside a sentence: share legend, chart alt text, document title. Tests updated to
  expect the two invisible isolate characters. HTML and `<script>` in names and messages were
  already inert (React text nodes; `window.__xss` stayed undefined), and the safety card never
  shows message text.

### 2. LINE: message text opens a new day (high)
- **Reproduce:** `2024/01/05(金)\n20:52\tゆい\t予定は\n2024/01/08 日本橋で\n20:53\tひろ\tok`. The
  second line of ゆい's message was read as the date line for 8 January (日 = Sunday), so ひろ's
  reply and everything after it that day moved three days. Same for `2024/01/08 sunny`.
- **Cause:** `core/src/line.ts` `weekdayIndex` took the first three letters / the first kanji.
- **Fix:** only a whole weekday name counts (Fri, Fri., Friday, Tues, Thurs, 金, 金曜, 金曜日).

### 3. Zip that unpacks past the limit (medium)
- **Reproduce:** an 890 kB zip holding one 400 MB `_chat.txt`. The app says "RUMU reads files
  up to 64 MB" but unpacked and parsed all 400 MB (3.3 s Chromium, 4.8 s WebKit on this
  machine; on a phone, a likely tab crash).
- **Cause:** `app/src/engine/pipeline.ts:73` and `flows/importChat.ts:52` looked at the picked
  file's size only; `core/src/read.ts` had no limit.
- **Fix:** `readExport(bytes, name, { maxTextBytes })` checks the zip's own size record in the
  fflate filter, before anything is allocated, and throws `ExportError('too-large')`; the
  pipeline passes its 64 MB. API addition only: the third argument is optional. `fflate` is
  now also a dev dependency of the app (its test builds the zip).

### 4. Japanese safety flags on everyday sentences (medium)
Each of these raised a flag: 彼女と会ってきた, 長男と遊んだ → control; わたしにたいして冷たい,
推しにたいして失礼 (= に対して), ポリスカーが来た, アリスカフェ → **crisis**; 喧嘩したくなかった,
邪魔したくなかった → consent; 髪ゴムつけてる → sexual health; オンライン見せて → control.
Cause: bare substrings in `core/src/safety.ts` `SAFETY_FLAGS_JA`. Fix: look-behind / look-ahead
guards (kanji before 男/女/ゴム/したくなかった, katakana around リスカ and ライン, して/する after
しにたい). The true cases still fire (他の男と会ってた, もうしにたい, リスカした, キスしたくなかった,
ゴムつけて). I read Japanese well but am not a native speaker: see owner item 3.

### 5. Pages deploy (medium)
`deploy.yml`'s build job ran `actions/configure-pages@v5` with a token limited to
`contents: read`. That action asks the Pages API for the site and needs `pages` permission, so
the job would fail before uploading. The app does not use its output (relative base), so the
step is removed. Could not be run here; verified by reading. The other workflows check out:
Node 22, `npm ci` in sync with the lockfile, Python 3.13 for parity, Playwright installed
beside the repo, copy and golden regeneration leave no diff.

### 6. Two tabs (medium)
Tab 1: Settings → Delete everything. Tab 2 (open on Chats) kept listing the chats and stayed
past the age gate until reloaded by hand; opening a row said "This file could not be read".
Cause: `storage/connection.ts` closed its handle on `versionchange` and told nobody. Fix: the
storage takes `onChangedElsewhere`; `main.tsx` reloads the tab.

### 11. Content security policy (hardening)
Nothing made a foreign request (checked, see section 2), but nothing prevented one either. The
built page now carries `default-src 'self'; script-src 'self'; connect-src 'self'; … form-action
'none'` as a `<meta>` (Pages sets no headers), build only. `style-src` needs `'unsafe-inline'`
because React writes `style` attributes. Worker, service worker, offline, update prompt and
manifest all still work in the three engines with no console error.

### 13. Tests that could not fail
I planted nine bugs. Six were caught. Three passed every test, and now do not:
leaving the **messages store full** in delete-everything (the old test looked only after the
stubborn tab closed, when the database is removed anyway); removing `timeZone: 'UTC'` from the
date formatter (passes on a UTC machine); `Math.floor` for the share.

---

## 2. Attacked and found solid

**Numbers vs the frozen Python (my own chats, not the 18 golden ones).** A seeded generator
wrote 1,250 synthetic chats in 7 timestamp styles (iOS/Android, 24 h and 12 h, U+202F before
am/pm, no comma, 2- and 4-digit years) with names like `Name: with colon`, `😀 Emo`, `~ Tilde`,
a leading left-to-right mark, trailing spaces; 1 to 5 people; CR, LF and CRLF; same-minute and
out-of-order messages; the 4 h and 24 h boundaries to the second; midnight and year ends; 12 AM,
12 PM, 0 AM, 13 PM, 24:00, 12:61, 31 February, Arabic-Indic digits; media, attachment, deleted,
edited, call and system lines in English and Spanish; emoji with modifiers and joiners; 400-
character and multi-line messages. Each was run day-first and month-first with `me` unset,
first and last. **7,122 comparisons** of parse digest, `JSON.stringify(stats)` and the excerpts
text: **0 differences**. The only two I met on the way (a byte-order mark; years below 1000)
are already named in `read.test.ts` and `divergence.test.ts`.

**What the app shows vs the core.** "You" is B and "them" is A on every screen (checked by
hand on `flags.txt`: your 60% / their 40%, your reply 3 min / theirs 1 min, starts 2 / 1).
Shares add to 100. Medians, not means. Dates: `13 Jan 2024`, `1 mar 2025`, `2025年4月4日`.
Numbers: `11,739`, `11.739`, `11,739`. Same text in UTC, Los Angeles and Kiritimati (browser
and both test suites).

**Privacy.** Across every tour in three engines: 0 requests to another origin, 0 non-GET
requests, `localStorage`, `sessionStorage` and cookies empty, the URL holds only a random chat
id. Cache Storage holds exactly the 13 shell files. Delete-everything leaves 0 records, also
after reload. The raw chat text is stored only while the date order is undecided and is gone
once answered (checked in IndexedDB before and after).

**Age gate.** Deep links (`#/settings`, `#/chat/x`) and reloads before ticking the box all
land on first run. After delete-everything the gate is back.

**Hostile text.** HTML and `<script>` in names and messages, a 5 MB single line (831 ms), a
100,000-message chat (about 1.0 s import in Chromium and Firefox, 1.6 s WebKit; longest frame
gap 63 to 90 ms, so the page stays responsive; reload to numbers under 200 ms).

**The app in browsers.** 190 screenshots in `/tmp/rumu-review/shots/` (contact sheets
`S1.png` … `S8.png`), looked at. Combinations actually run: 390x844 light in English (all
flows, Chromium; the long-chat, keyboard and update flows in all three engines); 360x740 dark
and 1280x800 light in Japanese and Spanish, every screen, in all three engines. Not run:
360x740 light and 1280x800 dark. No horizontal overflow on any screen, no clipping, Japanese
copy fits. Import by .txt, a real .zip (with a `__MACOSX` twin and an image beside the chat), paste,
both LINE fixtures, CRLF; wrong files (empty, notes, PNG, group, one person, zip without text,
broken zip) each give their own message; date-order question re-reads the chat; cancel and
reload mid-import store nothing; back and forward; per-chat delete; language switch; manifest
relative and installable; offline reload and the sample chat offline (Chromium, Firefox);
update prompt appears, Reload switches versions, old cache removed (all three); storage
blocked gives the explanation screen. Keyboard only: first run to overview without a mouse;
focus lands on each screen's `h1`; dialogs focus "Keep it" and return focus on Esc; one `main`,
one labelled `nav`, charts are `role="img"` with a sentence and a real table behind them.

**Code.** In the source files: no `any`, no `@ts-ignore`, no TODO, no stand-in (the stand-in core lives in test files only); the two
`dangerouslySetInnerHTML` render the app's own SVG icons. The final tree type-checks and
builds; the three history commits that did not build on their own are history only.

---

## 3. Left as they are (with the reason)

- **`10:30<TAB>meeting` inside an unquoted multi-line LINE message** is dropped as a system
  row. It cannot be told from a real system row without a real export.
- **"You unsent a message."** in a LINE export is dropped: the file does not say who "You" is.
- **No error boundary.** A render error would leave a blank page. I could not make one happen;
  a fallback screen needs words in three languages from PRODUCT.md.
- **Unused:** copy keys `common.them`, `err.retry`, `stat.starts.split` (PRODUCT.md owns
  them); `storage.updateChat`, `f.dayMonth`, `f.year` (used by tests only).
- **English/Spanish phrase and safety patterns** are the reference's, character for
  character; "pedo" or "std" inside ordinary talk will flag. Parity is the contract.

---

## 4. For the owner to decide or do

1. **Export a real LINE chat and a real WhatsApp chat from your phone and run them.** The LINE
   parser is written from descriptions (its header says so); every LINE result is unverified
   until then.
2. **Japanese-language WhatsApp exports are refused** ("This does not look like a WhatsApp or
   LINE export"): they write dates year-first, `[2024/01/13 10:00:00]`, which the reference
   never handled. This is the largest product gap I found. Adding it changes no reference
   number. Needs a real export to build against.
3. **Spanish (and other non-English) WhatsApp markers count as text messages:**
   `<Multimedia omitido>`, `imagen omitida`, `Se eliminó este mensaje`, `Llamada perdida`, and
   on iOS the "cifrados de extremo a extremo" notice becomes a message from the other person.
   On Android, system lines without a name ("Ana cambió su número") are glued onto the
   previous message. All of this matches the Python tool exactly, so fixing it means deciding
   that RUMU may differ from the reference here (the contract says additions go in new keys).
4. **"Messages per month" and the late-night share count text messages only; the headline
   counts everything.** On the sample chat the bars add up to fewer than 11,739. Either say
   "text messages" in the chart copy or count all kinds. A PRODUCT.md wording decision.
5. **Every Android export shows "1 line could not be read and was left out"** (the encryption
   notice has no sender). True, but it reads like a fault. Consider not counting that line.
6. **A native Japanese reader should read `SAFETY_FLAGS_JA` and `JA_LEXICON`** once. Still
   debatable after my fixes: ラーメン大好き and この曲好きだよ count as affection; コーヒー飲みすぎた
   flags substances; 誰と一緒に行くの？ flags control.
7. **GitHub:** Settings → Pages → Source "GitHub Actions" before the first deploy. The action
   majors (`checkout@v4`, `setup-node@v4`, …) were current when written; check for newer
   majors if GitHub warns about the Node runtime.
8. **For the lead's docs:** mention the content security policy, the `maxTextBytes` option of
   `readExport`, and that a tab reloads when another tab deletes everything.
