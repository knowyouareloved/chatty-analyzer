# Architecture

How RUMU is put together after sections 1 and 2, and why. For what the app says, see
[PRODUCT.md](PRODUCT.md); for how it looks, [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md).

## The shape

```
 file / paste
      │
      ▼
┌──────────── app (browser) ────────────┐
│  screens ── session ── engine client  │
│                            │          │
│              Web Worker ◄──┘ (or the same pipeline on the page)
│                  │                    │
│              @rumu/core               │   readExport → parseChat → participants
│                  │                    │   → computeStats → findSafetyFlags
│                  ▼                    │   buildNarrativeRequest · checkNarrative
│              IndexedDB                │   chats · messages · stats · settings
│                                       │   · consents · narratives
└──────────────────┬────────────────────┘
                   │  only after "Agree and send", only if a backend is configured:
                   │  one POST whose body is the text the consent screen showed
                   ▼
        backend (Cloudflare Worker) ───► model provider
        origin, size, shape, rate limit,     one call, no tools,
        daily spend cap; stores nothing      structured output
                   │
                   ▼  the answer, unchecked
        checkNarrative on the device: only what holds is shown and stored
```

Four packages of code, one of design and one of evidence:

| Folder | What it is | Depends on |
| --- | --- | --- |
| `core/` | Parsing, statistics, the narrative request, the narrator's prompt, the checker. TypeScript, no DOM, runs in Node, a tab or a worker. | `fflate` |
| `app/` | The installable web app. | `core`, React 18 |
| `backend/` | The Worker that holds the model key; `dev-server.mjs`, the same routes with a deterministic fake narrator. | `core` (types, prompt, schema) |
| `eval/` | 14 seeded fictional chats, a runner, scores, and its own fake narrator. | `core` |
| `design/` | Tokens, base CSS, brand marks, icons, mockups. | nothing |
| `reference/` | The original Python tool, frozen. The oracle the core is tested against. | Python |

The same thing has two names on purpose. People read "the written report"; the code and these
documents call it the **narrative**, its request the **narrative request**, and whoever writes
it (the model, or a fake) the **narrator**.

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
A 100,000-message chat takes under a second to parse and count, but that is still long enough
to freeze a phone. The engine runs in a module Web Worker. If the worker cannot start, never
reports ready, or dies mid-job, the same pipeline runs on the page, through the same typed
messages (`app/src/engine/protocol.ts`), so there is one path to test. The browser test runs
every scenario twice: with the worker, and with the worker script blocked.

**5. Progress reports steps, not a percentage.**
The core's functions are single synchronous calls. The import screen shows three named steps
(opening, reading, counting) rather than inventing a percentage it cannot know.

**6. Messages are stored as columns, not objects.**
`app/src/engine/compact.ts` packs a chat into columns (typed arrays for timestamps, senders and
kinds) before it crosses the worker boundary or goes into IndexedDB. A long chat is then a
few buffers instead of a hundred thousand objects.

**7. IndexedDB, hand-written, with append-only migrations.**
Six stores: `chats`, `messages`, `stats`, `settings`, and since section 2 `consents` and
`narratives` (migrations 2 and 3). `MIGRATIONS[n]` upgrades version n to n + 1 and a shipped
migration is never edited. "Delete everything" empties all six, including the age confirmation,
so that "everything" is literally true.

**8. No UI kit, chart library, state library or router.**
Six charts, two dozen components and nine routes do not need them, and each would be code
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
A small zip can hold hundreds of megabytes. `readExport` reads the size each entry declares
and refuses with `too-large` before unpacking, so the 64 MB limit applies to what the file
becomes, not what it weighs.

### Decisions of section 2

**14. The one new privacy rule is consent as a preview.**
Section 1's rule was "no request with user data". Section 2 replaces it with: nothing leaves
the device until the user has seen the exact text that will be sent and agreed, for that chat.
So the consent screen is not a description of the request. It renders the `NarrativeRequest`
object the core built, and "Agree and send" sends `JSON.stringify` of that same object. One
function (`requestText`) produces the text that is shown, remembered and sent, so the three
cannot differ by a space. The agreement stored for a chat holds that text; "try again" may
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
A Cloudflare Worker with two routes. It validates origin, size and shape itself, makes one call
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

## How it is tested

| Layer | What | Where |
| --- | --- | --- |
| Core | Unit, golden parity with Python, property and hostile-input tests | `core/tests/` |
| Core | Parity regenerated from Python in CI | `.github/workflows/ci.yml` |
| App | Components, flows, storage (on `fake-indexeddb`), worker protocol | `app/src/**/*.test.ts(x)` |
| App | Built app in Chromium, Firefox and WebKit, phone and desktop, worker on and blocked | `app/tests/smoke.mjs` |
| App | The consent and narrative flow against the dev server, same three engines and two sizes | `app/tests/narrative.mjs` (run by `smoke.mjs`) |
| Backend | Routes, validation, CORS, ledger, privacy, parity with the dev server, the fakes against the real checker | `backend/tests/` |
| Eval | The chats, the scores, each faulty mode on every chat, the committed baseline | `eval/tests/`, `npm run eval` |

The browser test asserts the privacy rule. Without a backend: zero requests to another origin
and zero non-GET requests across import, reload and delete. With one: nothing to the backend
before the written report is opened, then one bodiless `GET /v1/health`, no `POST` from the
consent screen, exactly one `POST` per agreement or retry whose body is byte for byte what
`buildNarrativeRequest` gives for that chat, and no other origin, ever.

## Known limits

- The LINE parser is written from published descriptions and synthetic fixtures. It has not
  met a real export.
- Offline reload is verified in Chromium and Firefox. Playwright's WebKit cannot reload while
  offline, so Safari's engine is not covered for that one step.
- The core's regular expressions use look-behind: Safari 16.4 or later.
- A WhatsApp export from a phone set to Japanese writes dates year-first
  (`[2024/01/13 10:00:00]`) and is refused for now. LINE exports in Japanese work.
- Spanish WhatsApp system lines (media omitted, deleted, calls) are counted as text, exactly
  as the Python reference counts them. Fixing it means changing a reference number, so it
  waits for a deliberate decision.
- Statistics assume two people. A group chat is refused with a clear message.
- The weekday, hour and month charts count text messages; the headline counts every message.

Limits of the narrative, which the app's copy and these documents do not hide:

- **It has not met a real model.** The Worker was tested in Node with fakes and once by hand in
  Cloudflare's local runtime with a pretend provider. Whether the provider accepts the request
  as written, the model name, the output length and time limit, and the bill are on the list in
  [BACKEND.md](BACKEND.md#verify-on-the-first-deploy).
- **The checker verifies evidence, not reasoning.** "They are losing interest" with a true
  message count attached passes. So does a number used for something it does not measure.
- **The checker does not read who the prose is about.** Claims are checked for the right
  person; a sentence that says "you wrote" over a claim that says `by: 'them'` passes. The dev
  server's `swapped-person-prose` mode keeps this in view, and the evaluation has a heuristic
  score for quotes (with known false alarms). Nothing reads per-person numbers in prose.
- **Tone is not checked** beyond emoji, exclamation marks and written laughter in the safety
  section. Unkindness, a diagnosis of the other person, or advice that should not be given are
  the prompt's job, and nothing measures them yet.
- **Not every way of writing a number is read** (ordinals in words, "half", "a couple", Roman
  numerals; the list is in [core/README.md](../core/README.md#what-the-checker-cannot-guarantee)).
- **Masking can miss.** Phone numbers, e-mail addresses and links are matched by pattern, and
  names inside messages are never removed. The consent screen says so and shows every message.
- **The text goes on to the model provider**, which handles it under its own terms. The Worker
  cannot promise anything on its behalf; Cloudflare carries and decrypts the traffic.
- **The origin check stops other web sites, not a program that lies about its origin.** Such
  a program is held by the rate limit and the daily cap. People behind one shared network
  address share one rate allowance.
- **The evaluation's numbers describe the fakes.** They show the mechanism works, not how a
  model's free prose will score.

## What section 3 adds

The reply helper: paste what they just sent, get three replies in your own voice. The plan is to reuse
this section's parts rather than add a second path to the network: the same consent-as-preview
rule for whatever it sends, the same backend (a second route under the same ledger and limits),
the same idea of checking a model's answer on the device before showing it, and the evaluation
harness extended with reply cases. What it needs that does not exist yet is a description of how
the user writes (length, rhythm, words) computed by the core, and safety rules for replies:
no reply that pushes past a "no", and none at all when the chat's flags call for a pause.
