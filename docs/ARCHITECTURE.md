# Architecture

How RUMU is put together, and why. For what the app says, see [PRODUCT.md](PRODUCT.md); for how it
looks, [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md); for the server, [BACKEND.md](BACKEND.md); for the way into the App
Store, [SHIPPING.md](SHIPPING.md).

## The shape

```
 file, paste, or shared into the iPhone app          a message somebody sent (paste, or a screenshot)
      │                                                    │
      ▼                                                    ▼
┌───────────────────────────── app (browser, or the iOS shell) ─────────────────────────────┐
│  screens ── session ── engine client ── Web Worker (or the same pipeline on the page)      │
│                                              │                                             │
│                                         @rumu/core                                         │
│   read:   an export → messages → computeStats → findSafetyFlags                            │
│   report: buildNarrativeRequest ............................. checkNarrative               │
│   reply:  assessSituation ─ stop? the coach, and no request exists                         │
│              └─ style · evidence · similar moments → ReplyRequest ... checkReplies         │
│                                              │                                             │
│   IndexedDB: chats · messages · stats · settings · consents · narratives ·                 │
│              replies · replyConsents                                                       │
└──────────────────────────────────────────────┬─────────────────────────────────────────────┘
                                               │  only what a preview showed, only after the
                                               │  person agreed, only if a backend is configured
                                               ▼
             backend (Cloudflare Worker): /v1/narrative · /v1/replies · /v1/read-screenshot
             origin, size, shape, limits per client, one daily budget; stores no content
                                               │  one call, no tools, structured output
                                               ▼
                                        model provider
                                               │  the answer, unchecked
                                               ▼
             checked on the device: only what holds is shown and stored
```

| Folder | What it is | Depends on |
| --- | --- | --- |
| `core/` | Parsing, statistics, the requests, the prompts, the stop coach, the checkers. TypeScript, no DOM, no network; runs in Node, a tab or a worker | `fflate` |
| `app/` | The installable web app | `core`, React 18 |
| `backend/` | The Worker that holds the model key; `dev-server.mjs`, the same routes with deterministic fakes | `core` (types, prompts, schemas, validators) |
| `eval/` | Seeded fictional chats, the scores, the studies behind each method, and fakes of its own | `core` |
| `native/` | The iOS shell: a Capacitor project, a share extension, one small Swift class. Not one of the npm workspaces | the built `app` |
| `store/` | Listing texts, legal pages, screenshots, and the answers to Apple's questions with their proofs | nothing |
| `design/` | Tokens, base CSS, brand marks, icons, mockups | nothing |
| `reference/` | The original Python tool, frozen. The oracle the core is tested against | Python |

The same thing has two names on purpose. People read "the written report"; the code calls it the **narrative**, its request the
**narrative request**, and whoever writes it (the model, or a fake) the **narrator**. People read "drafts"; the code calls a set of three a
**reply set** and each one an **option**.

## Decisions

**1. Keep the Python tool as an oracle instead of trusting a rewrite.**
A port that "looks right" drifts. `reference/tools/make_golden.py` runs the Python tool on 18
chats and writes its output; `core/tests/golden.test.ts` requires the TypeScript core to
reproduce it byte for byte, and CI regenerates the files so they cannot be edited by hand.
The cost is `core/src/py.ts` and `pyre.ts`, which reproduce Python's rounding, string length,
sort order and regular expressions where JavaScript differs. The alternative, comparing with a
tolerance, would have hidden exactly the off-by-one errors a statistics tool must not have.
Where the two legitimately differ, there is a test named `divergence: ...` showing both answers.

**2. Additions never change a reference number.**
Japanese statistics, LINE call lengths and Japanese safety patterns live in extra keys
(`stats.ja`, `stats.line_call_minutes`). `referenceStats()` strips them, and the golden tests
compare what is left.

**3. The core cannot reach the network, by construction.**
It has no DOM types and no `fetch`. It builds what would be sent and checks what comes back;
the one piece of code that talks to a server lives in the app (`app/src/narrator/client.ts`),
behind an explicit user action (decisions 14 to 19 below).

**4. Analysis runs off the main thread, with a fallback that is the same code.**
Reading and counting a long chat takes seconds, long enough to freeze a phone. The engine runs in a module Web Worker. If the worker cannot start, never
reports ready, or dies mid-job, the same pipeline runs on the page, through the same typed
messages (`app/src/engine/protocol.ts`), so there is one path to test. The browser test walks
from the first screen to the overview twice: with the worker, and with the worker script blocked.

**5. Progress reports steps, not a percentage.**
The core's functions are single synchronous calls. The import screen shows three named steps
(opening, reading, counting) rather than inventing a percentage it cannot know.

**6. Messages are stored as columns, not objects.**
`app/src/engine/compact.ts` packs a chat into columns (typed arrays for timestamps, senders and
kinds, and one UTF-8 buffer with lengths for all the text) before it crosses the worker boundary or goes into IndexedDB. A long
chat is then a handful of buffers instead of half a million objects. The worker keeps the last chat it worked on, already
unpacked, under a fingerprint of its content, so the next message pasted for the same chat does not send it over again; deleting empties that memory.

**7. IndexedDB, hand-written, with append-only migrations.**
Eight stores: `chats`, `messages`, `stats`, `settings`, since section 2 `consents` and
`narratives`, since section 3 `replies` and `replyConsents`. `MIGRATIONS[n]` upgrades version n to n + 1 and a shipped
migration is never edited. "Delete everything" empties all of them, including the age confirmation,
so that "everything" is literally true. Work that takes a while (counting, an answer on its way, a copy read back) checks inside the
transaction that writes whether its chat is still there and "you" is still the same person.

**8. No UI kit, chart library, state library or router.**
Six charts, some seventy small components and under twenty routes do not need them, and each would be code
that handles private data without anyone on the project having read it. The charts are SVG
drawn at measured width, each with a sentence description and a table alternative. One rule
(`app/src/charts/thin.ts`) decides when a chart has too little behind it to be drawn, on the
overview and in the report alike.

**9. The service worker is written by hand and caches only the built shell.**
The build fills in the file list. It never caches a response it was not told about at install,
never touches another origin or a non-GET request, and a new version waits until the user
presses Reload. Chats never pass through `fetch` at all, so they cannot end up in a cache.

**10. The words live in one document.**
`docs/PRODUCT.md` holds every string in English, Spanish and Japanese. `npm run copy -w app`
generates the app's tables from it, and a test fails if they drift.

**11. Safety comes before everything, and is deliberately simple.**
`findSafetyFlags` matches words in three languages. The card says so ("it only matches words,
so it can be wrong"), shows counts and dates but never message text, cannot be dismissed, and
appears above the first number.

**12. The browser is told to enforce the privacy claim, per build.**
The built page carries a content security policy written by the build (`app/build/static-files.ts`).
With no backend configured, `connect-src` is the page's own origin and nothing else. With
`VITE_RUMU_API` set, it is that origin plus exactly the backend's; a value that is not a plain
http(s) address stops the build instead of shipping a policy for a mistyped host. A bug or a
future dependency that tried to send something elsewhere would be refused by the browser, not
only caught by a test.

**13. Size is checked before unpacking.**
A small zip can hold hundreds of megabytes, and a large one can be mostly photos. A file may weigh 64 MB, a zip 256 MB, and the
chat text inside may unpack to 64 MB: `openExport` reads the size each entry declares, unpacks only the entries that hold chats, and refuses with
`too-large` before unpacking anything else. The page never holds the file: it hands it to the worker as a `Blob`, unread.

### Decisions of section 2

**14. The one new privacy rule is consent as a preview.**
Section 1's rule was "no request with user data". Section 2 replaces it with: nothing leaves
the device until the user has seen the exact text that will be sent and agreed, for that chat.
So the consent screen is not a description of the request. It renders the `NarrativeRequest`
object the core built, and "Agree and send" sends `JSON.stringify` of that same object. One
function (`requestText`) produces the text that is shown, remembered and sent, so the three
cannot differ by a space. The agreement stored for a chat holds that text and to whom it goes; "try again" may
reuse it only while the request would be byte for byte the same, otherwise the screen is
shown again. The health check that decides whether to offer the feature carries nothing and
is made only when the written report's screen is open.

**15. What is sent is decided in the core, and it is the minimum.**
`buildNarrativeRequest` returns the language, two names (`You` and `Them` unless the user opts
into real ones), `SentStats` and the excerpts. `core/src/sent.ts` lists what `SentStats` holds
and what stays behind (names, the word lists, the per-day counts, the longest messages).
Excerpts are single messages, at most 60 and 6,000 characters by default, with phone numbers,
e-mail addresses and links masked. Names inside message text are not rewritten: the user reads
and approves the text as it is, and a silent rewrite would make the preview a lie.

**16. The narrative is checked on the device, claim by claim.**
A model's prose cannot be trusted with numbers, so it is not asked to be trusted. Every
paragraph must carry claims, and `checkNarrative` verifies each against the request that was
sent: a stat claim's path must exist in the sent stats and its value must match; a quote
claim's words must be in the excerpt it names; every number and every quotation in the text
must be covered by one of the paragraph's own claims; a safety section may exist only when the
device found a safety flag, and carries no emoji, exclamation mark or laughter. What fails is
dropped and counted, never repaired, and the screen says how many paragraphs were withheld and
why. Only checked text is stored. The alternative, checking on the backend, would mean
trusting the backend; this way it can return anything and the worst case is an empty screen.

**17. Claims say whose number and whose words: `by` and `of`.**
The first checker could not see a narrator giving one person's message or count to the other.
Now a quote claim must name its writer (`by: 'you' | 'them'`) and a claim on a per-person
number its owner (`of`), and both are compared with the request (`excerpt.sender`,
`stats.who`). `of` is required rather than optional, because an optional field would be left
out exactly when it matters. In "What this rests on" the app names the writer from the excerpt
that was sent, never from the claim.

**18. The backend exists only to hold a key, and it fails closed.**
A Cloudflare Worker with three routes for the model and one that says whether it is there. It validates origin, size and shape itself, makes one call
with no retries and no tools, and returns the model's JSON unchecked. Money is guarded by a
ledger in one Durable Object (strongly consistent, unlike KV): before a call the worst case is
set aside, afterwards the real cost replaces it, and if the answer never came the worst case
stays counted. Anything missing or unreachable refuses: no prices set, no key, the ledger down,
the cap reached. It stores no request or answer and logs one line of numbers and fixed words
per request; a test plants a marker in every text a request can carry and searches everything
written. [BACKEND.md](BACKEND.md) has the details and the deployment guide.

**19. Without a backend the sending code does not exist.**
`VITE_RUMU_API` is read at build time. Unset, the narrator client is never created, the screen
says the written report is unavailable and why, and every other feature works. Offline and "the
service is not answering" are told apart and said plainly.

**20. Everything is developed against a deterministic fake, and the fake is held to the checker.**
`backend/dev-server.mjs` serves the Worker's routes with a narrator that builds a true
narrative from the request alone and can be switched into faults (a wrong number, an invented
quote, a swapped speaker, each error code, a slow or dropped connection). A parity test keeps
its answers equal to the Worker's. The app's browser test and the evaluation run against it.
`eval/` has a second, independent fake with the same mode names, so a fault in one fake does
not hide behind the other.

**21. Prompt changes are measured, not judged by eye.**
`npm run eval` runs a narrator over 14 seeded chats (three languages, WhatsApp and LINE, with
and without safety topics, short, long, lopsided) and reports paragraphs rejected and why,
claim coverage, the safety section's handling, language, attribution and length. For the fakes
it also requires that every planted fault is caught and nothing else is refused; the results
are committed and CI fails when they go stale.

### Decisions of sections 3 to 5

**22. The stop coach runs before a request can exist.**
`assessSituation` reads the message, the note and, in windows that depend on the reason, the chat. When it says stop,
`prepareReply` returns no request, so there is nothing a later mistake could send. Ten reasons, the most serious
first. Under 18 always stops. There is no way to continue anyway: it would turn the coach into decoration, and the honest answer to
a wrong stop is a measured false-stop rate. The coach is a list of word rules and two counts. A classifier learned from the
same sentences was worse at the same false-stop rate, so it was not made a judge; it only raises a **doubt**, and then
the app asks the person one question.

**23. The model may say stop too.**
Word rules miss freely worded refusals. So the answer's schema has an honest way out: no options and a reason. The app
shows the same screen and says that an AI judged it, because there it cannot show which words did it.

**24. The request for replies is built from parts, and the preview is the request.**
The message, a note, the lines before, how the reader writes (counts and up to eight short phrases), how the other person
writes (numbers only), up to three earlier moments, counts from the chat, a dated list of current expressions, drafts already seen.
Each part has a switch, each moment its own. What is on the page after switching is the object that is stringified and sent, and the browser test compares the bytes.
`care`, the list of serious topics nearby, cannot be switched off: it only makes the answer more careful.

**25. A remembered agreement covers kinds of parts, not a blank cheque.**
"Skip this page next time" is stored per chat with the kinds of parts that were on. A kind that was not agreed to is
left out. The preview comes back by itself when a serious topic is near, when an earlier message touches one, or when the coach is in doubt. The drafts screen always says what went, from the stored request.
A picture is never covered: agreement is for that one picture. Bringing back a saved copy of the data does not bring back an agreement.

**26. A screenshot is drawn again before it is shown.**
The app trims, scales and re-encodes it on the device, so that what is shown is what goes, and the file's hidden data (place, time, phone) does not.
What comes back is text, which the person corrects; only the corrected text reaches the coach and a request.

**27. Methods are kept when they beat something simple.**
How a person writes: counts of length, punctuation, emoji and the like, compared with message length alone and with letter sequences.
Similar moments: compared with "the latest message" and with plain word overlap; no embedding service, because that would send the chat away.
Evidence: intervals that treat messages of one day as related, compared with textbook ones. The studies are in `eval/`, with sample sizes, and their
results are committed.

**28. A count is not a cause, and the app does not let it look like one.**
A comparison is shown only when it survives a correction for how many were tried, always with both counts, and in a sentence that would read the same if
the difference pointed the other way. The checker refuses a draft's reason that promises an effect or claims a feeling.

**29. One pipeline spends money.**
`backend/src/ask.ts` is the only place that calls the model: reserve the worst case, call once, settle. The three jobs are rows in a table (size limit, validator, prompt,
output limit, time limit). They share one daily budget; one client may take only a part of it.

**30. What a person can delete, they can also take away and bring back.**
"Save a copy of my data" writes one readable JSON file with everything on the device. Reading it back trusts nothing in it: fields are checked, numbers are counted again,
what is already there stays. The test is export, empty device, read back, compare every record.

**31. The iOS app is the web app in a shell without plugins.**
Capacitor's web view loads the built files from the app itself. One Swift class of our own does five small things: hand over what was shared, forget it, forget everything, save a file, a light tap.
No plugin, because each would be code with access to the chats that nobody here has read. The share extension copies one item into a folder
that only it and the app can open; it does not read it and has no code that could send it. "Delete everything" empties that folder too; if the phone refuses, everything else is deleted all the same and the app says what is left. Chats are kept out of phone backups.

**32. RUMU is for people aged 18 and over, and the same line holds everywhere.**
The age box, the coach, the prompts, the store rating. Whoever confirmed the lower age of earlier versions is asked once more; the confirmation is stored with the age that was confirmed.

**33. One way in, and a file is asked about only when it has to be.**
Every door (picker, drop, paste, a guide, the share sheet) leads to the same steps, in `app/src/flows/bringIn.ts`. A file with several chats becomes a list of those between two
people; the others are counted in a sentence, and only the chosen one is ever stored. A chat with the same two names and from the same app as a stored one is put together with it in memory first, so that the
question carries real numbers; with no message in both, "Keep both" comes first, because two people can have the same name.

**34. A newer export adds; it never takes away.**
`mergeChats` matches messages by writer, words and minute, and by how often they occur. A stored message that is missing from the newer file stays; one that was edited or deleted since is shown as it is now.
If the two files were written in different time zones, the shift is found from the messages they share. If the newer file proves that days and months of the stored chat were read the wrong way round, they are put right. The record, the messages and the numbers change in one transaction, which refuses if the stored chat is not the one that was merged from.

## How it is tested

| Layer | What | Where |
| --- | --- | --- |
| Core | Unit, golden parity with Python, property and hostile-input tests | `core/tests/` |
| Core | Parity regenerated from Python in CI | `.github/workflows/ci.yml` |
| App | Components, flows, storage (on `fake-indexeddb`), worker protocol | `app/src/**/*.test.ts(x)` |
| App | Built app in Chromium, Firefox and WebKit, phone and desktop, worker on and blocked | `app/tests/smoke.mjs` |
| App | An Instagram archive, Telegram, a newer WhatsApp export: what is listed, stored and counted | `app/tests/import.mjs` (run by `smoke.mjs`) |
| App | Accessibility on every screen and state: axe, large text, a narrow window, the keyboard alone | `app/tests/access.mjs`, `app/tests/tour.mjs`, [ACCESSIBILITY.md](ACCESSIBILITY.md) |
| App | The overview and the report while the window goes from 1280 to 320 px and back, and after a picture of the whole page: every number stays, whole and in its place | `app/tests/widths.mjs` (run by `smoke.mjs`) |
| App | The written report's and the reply helper's whole way, against the dev server, same engines | `app/tests/narrative.mjs`, `app/tests/replies.mjs` (run by `smoke.mjs`) |
| App | What the browser keeps by itself: a profile on disk, searched after everything was deleted | `app/tests/traces.mjs` |
| App | The page inside the iPhone shell, with the phone played by the test: what was shared, saving, the notch | `app/tests/shell.mjs` |
| Backend | Routes, validation, CORS, ledger under load, privacy, parity with the dev server, the fakes against the real checkers | `backend/tests/` |
| Eval | The chats, the scores, each faulty mode, the committed results | `eval/tests/`, `npm run eval` |
| Native | Project files, ids, words, icons, privacy manifest, no network code in our Swift | `native/check.mjs`, part of `npm test` |
| Words | Three languages with the same holes, no lost key, the app's tables equal to PRODUCT.md | `design/tools/check-copy.mjs`, `app/src/i18n/copy.test.ts` |
| Store | Field lengths, banned words, legal pages in step in three languages | `store/tools/check.mjs` |

The browser tests assert the privacy rule. Without a backend: zero requests to another origin and zero non-GET requests across import, reload and delete.
With one: nothing before the feature is opened, then one bodiless `GET /v1/health`; no `POST` from a preview; one `POST` per agreement, whose body is byte for byte
what the page showed; and no other origin, ever. For replies also: a message that stops never becomes a request, and a request on its way is abandoned when the chat, the agreement or "which one is you" changes, even in a second tab.

## Known limits

All of them, in one place. Where a number is given, the study behind it is in [eval/README.md](../eval/README.md).

**Not met yet.** Built and tested, but never against the real thing:

- **No real model has written a report or a draft, or read a screenshot.** Everything runs against deterministic fakes. How good, how safe and how expensive a
  real model is, is unknown until the first deployment. The pictures in `store/` and the README show drafts written by hand.
- **The iOS app has never been compiled.** There was no Mac. Its Swift was type-checked on Linux against stand-ins. [SHIPPING.md](SHIPPING.md) separates what was checked from what only a Mac or a phone can show.
- **Four of the formats have never met a real file.** LINE is written from published descriptions; Instagram, Telegram and WhatsApp's year-first dates from what is generally known of the formats, not from their documentation. All were tested with made-up files only. The other WhatsApp formats come from the original Python tool.
- **The Worker has never run on Cloudflare**, only in its local runtime.
- **No native reader has checked the Spanish and the Japanese** ([NATIVE-READER.md](NATIVE-READER.md)), and no lawyer the legal pages.

**The stop coach misses.** It matches words.

- On its last two held-back sets, each seen for the first time (366 refusals, ages, crises and the like in three languages; 336 everyday sentences chosen to be hard), it missed 170 (46%) and stopped 14 by mistake
  (4%). Crisis said indirectly was missed 24 of 36 times. The rules were widened after each run, so later runs on the same sentences prove nothing.
- The question it asks when in doubt brings what slips past both from 86 to 42 of 159, and it also comes up on about one in ten ordinary messages (33 of 367).
- The sentences were written by the same hand as the rules. Real chats will differ.
- An age is looked for in the whole chat, and hints count as well as numbers: "school tomorrow", "学校行ってくる", "I have to ask my dad". One of them, written by an adult student who lives at
  home, closes the reply helper for that chat, for up to eight years after the message. There is no way to answer it. Of 92 everyday sentences about numbers, schools and parents, chosen to be hard, 14 still do this.
- The model's own stop is the second net, and it has not been measured. The app says on every drafts screen that a no can be missed.

**The checks verify evidence, not judgement.**

- `checkReplies` refuses plain pressure, guilt, invented facts and numbers. Of 54 manipulative drafts worded subtly and held back, it let 48 through on the first run: the prompt has to hold those.
- `checkNarrative` verifies numbers, quotes and whose they are. "They are losing interest" next to a true count passes. It does not read whether the sentence names the same person as its claim, nor tone beyond the safety section.
- Not every way of writing a number is read ([core/README.md](../core/README.md#what-the-checker-cannot-guarantee)).

**Counts describe an export.** It ends on some day and may lack messages. Statistics assume two people; groups are refused. The weekday, hour and month charts count text messages, the headline counts everything.
Spanish WhatsApp system lines are counted as text, as in the Python reference. A message edited in Telegram stays twice after a newer export is
added: without the app's own edit mark RUMU keeps both rather than lose one. Somebody whose name in the contacts changed between two exports is a new chat.

**Privacy has edges.**

- Masking can miss ("snap is mayaxo" stays), and names inside messages, moments and pictures are never removed. The previews say so.
- What is sent goes on to Anthropic under its own terms, and Cloudflare carries and decrypts the traffic.
- The age box is a person's own word.
- A browser keeps things of its own that RUMU cannot delete: its history, the tabs it restores, words once typed. So no page title holds a name, and
  every field asks the browser to remember nothing. Chromium overwrites deleted database records only when it needs the room: after "Delete everything" somebody with access
  to the files of the profile could still find pieces of them until the browser's data for the site is cleared.
- The page asks browsers not to translate it, because a translation service would get the words of the chat. That a browser follows this was not tested.
- Storage on the device is not encrypted by RUMU: whoever can open the phone can open the chats. The saved copy is plain text.

**The service can be used up.** A client is a network address, so a campus shares one allowance. The origin check stops other web sites, not a program. Around midnight UTC two days' budgets can be spent.

**Accessibility was checked by machines and by keyboard only.** No screen reader has been run ([ACCESSIBILITY.md](ACCESSIBILITY.md) has the list for a person with a phone), and there has been no outside audit.

**Very long chats.** Measured with 500,000 messages (34 MB) on a two-core machine, in Chromium, Firefox and WebKit (`app/tests/large.mjs`): import about 7 s, "which one is you" 3 to 4 s, opening the app again under half a second, the first
reply for that chat 8 to 12 s and later ones about 1 s, saving a copy 2 s and bringing it back 5 to 7 s. The page went up to 0.1 s without a new frame, 0.2 s in WebKit. All processes of the browser together grew by 0.7 to 1.5 GB: an iPhone may end a web view of
that size, and nobody has tried. With 100,000 messages it is 0.2 to 0.5 GB.

**Very large files.** Up to 256 MB for a zip is a limit that was set, not one that was measured on a phone: the whole file is in the worker's memory while it is opened, and iOS may end a page before that.

**Browsers.** Safari 16.4 or later (the core's regular expressions use look-behind). Offline reload is verified in Chromium and Firefox; Playwright's WebKit cannot reload offline, so Safari's engine is not covered for that one step.
