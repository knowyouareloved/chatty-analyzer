# Architecture

How RUMU is put together after section 1, and why. For what the app says, see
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
│                  ▼                    │
│              IndexedDB                │   chats · messages · stats · settings
└───────────────────────────────────────┘
        no server in section 1
```

Three packages of code and one of evidence:

| Folder | What it is | Depends on |
| --- | --- | --- |
| `core/` | Parsing and statistics. TypeScript, no DOM, runs in Node, a tab or a worker. | `fflate` |
| `app/` | The installable web app. | `core`, React 18 |
| `design/` | Tokens, base CSS, brand marks, icons, mockups. | nothing |
| `reference/` | The original Python tool, frozen. The oracle the core is tested against. | Python |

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
It has no DOM types and no `fetch`. Anything that talks to a server will live in the app,
behind an explicit user action, starting in section 2.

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
Four stores: `chats`, `messages`, `stats`, `settings`. `MIGRATIONS[n]` upgrades version n to
n + 1 and a shipped migration is never edited. "Delete everything" empties all four, including
the age confirmation, so that "everything" is literally true.

**8. No UI kit, chart library, state library or router.**
Two charts, a dozen components and five routes do not need them, and each would be code that
handles private data without anyone on the project having read it. The charts are SVG drawn at
measured width, each with a sentence description and a table alternative.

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

**12. The browser is told to enforce the privacy claim.**
The built page carries a content security policy that allows only its own origin. A bug or a
future dependency that tried to send something elsewhere would be refused by the browser, not
only caught by a test.

**13. Size is checked before unpacking.**
A small zip can hold hundreds of megabytes. `readExport` reads the size each entry declares
and refuses with `too-large` before unpacking, so the 64 MB limit applies to what the file
becomes, not what it weighs.

## How it is tested

| Layer | What | Where |
| --- | --- | --- |
| Core | Unit, golden parity with Python, property and hostile-input tests | `core/tests/` |
| Core | Parity regenerated from Python in CI | `.github/workflows/ci.yml` |
| App | Components, flows, storage (on `fake-indexeddb`), worker protocol | `app/src/**/*.test.ts(x)` |
| App | Built app in Chromium, Firefox and WebKit, phone and desktop, worker on and blocked | `app/tests/smoke.mjs` |

The browser test also asserts the privacy claim: zero requests to another origin and zero
non-GET requests across import, reload and delete.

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
- The monthly chart counts text messages; the headline counts every message.
- Statistics assume two people. A group chat is refused with a clear message.

## What section 2 adds

A small backend (a Cloudflare Worker) that holds the model key, the excerpt selection already
in the core (`buildExcerpts`), a narrative that is checked against `stats` before it is shown,
and the consent screen that says exactly what leaves the device.
