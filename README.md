# RUMU

**A private texting coach that knows your actual chat.** Export a WhatsApp or LINE conversation, open it in RUMU, and get an honest read of it, numbers first. The chat is read and counted on your own device. Nothing leaves it unless you ask for the written report, see the exact text that would be sent, and agree.

<p>
  <img src="docs/screens/first-run.png" alt="RUMU's first screen: what stays on this device, and the age confirmation" width="250">
  <img src="docs/screens/overview.png" alt="The overview of the sample chat: a safety card first, then 11,739 messages split 41% and 59%" width="250">
  <img src="docs/screens/overview-dark.png" alt="The same overview in dark mode" width="250">
</p>
<p>
  <img src="docs/screens/report-balance.png" alt="The Balance screen of the full report: of 411 conversations you started 172 and Maya Ortiz 239, with a chart of who started more each month" width="250">
  <img src="docs/screens/consent.png" alt="The consent screen: where the text would go, who keeps it, and the choice between sending 'You' and 'Them' or the real names" width="250">
  <img src="docs/screens/written-report.png" alt="The written report: a notice that an AI wrote it and RUMU checked it, then paragraphs, two of them opened to show the message and the number they rest on" width="250">
</p>

<sub>The written report in the last screenshot comes from the test narrator used in development, which builds plain sentences from the numbers. No real model has written one yet.</sub>

RUMU stands for "rizz up, money up". It started as a [Python command-line tool](reference/README.md) and is being rebuilt as an app in five sections. **Sections 1 and 2 are done: the foundation, and the report in the app with an optional written report.** The reply helper comes next (see [Roadmap](#roadmap)).

## What works today

- **Import** a WhatsApp export (iOS or Android, `.txt` or `.zip`) or a LINE export, by file, drag and drop, or paste. A sample chat is built in.
- **Overview**: share of voice, days active, longest streak and silence, typical reply time for each person, who starts conversations, busiest day, late-night share, and two charts (per month, per hour), each with a table alternative.
- **The full report**, four screens counted entirely on the device:
  - *Balance*: who writes more and who starts, overall and month by month.
  - *Rhythm*: hour of the day, day of the week, messages per month, streaks and the longest silences.
  - *Warmth*: affectionate phrases per month, and a ledger of who says which phrase how often.
  - *Words*: most used words and emoji, the longest messages, calls.

  Every chart is hand-drawn SVG with a one-sentence description and the same numbers as a table. A chart with too little behind it (fewer than 50 text messages, or fewer than three months) is replaced by a sentence saying so.
- **The written report** (optional): a language model writes a few paragraphs about the chat. Before anything is sent you see the request itself, word for word. When the text comes back, the device checks every number and every quote in it against the chat; a paragraph that does not hold is withheld, and the screen says how many were. Under each paragraph, "What this rests on" shows the numbers and messages it claims.
- **Safety first**: if the chat mentions consent, control, self-harm, gambling or drugs, a plain card appears above every number, and a line on every report screen points back to it. It never jokes and never quotes messages.
- **English, Spanish and Japanese**, in the interface, in what the analysis recognises, and in the written report.
- **Installable and offline**: add it to a phone's home screen. Everything except the written report works with no connection, and the app says plainly when that one part is unavailable and why.
- **Take it back**: agreement is per chat and can be withdrawn in Settings; a written report can be deleted on its own; "Delete everything" empties the device's storage.

## What is not here yet

- No reply suggestions. That is section 3.
- **The written report has never run against a real model.** The backend is built and tested with a fake provider, and the app and the evaluation run against a deterministic fake narrator. The first real deployment has a checklist in [docs/BACKEND.md](docs/BACKEND.md#verify-on-the-first-deploy). A build with no backend configured, which is the default, shows the written report as unavailable and says why.
- **The check covers claims, not prose.** It verifies numbers, quotes and who each claim is about. It cannot tell whether a sentence follows from its evidence, or whether the sentence names the same person as its claim. The full list is in [core/README.md](core/README.md#what-the-checker-cannot-guarantee).
- No App Store build. The iOS wrap is section 5.
- **The LINE parser has not been checked against a real export.** It is written from published descriptions of the format and tested on synthetic files.
- A WhatsApp export from a phone set to Japanese (year-first dates) is not read yet; LINE in Japanese is.
- Needs Safari 16.4 or later (or any current Chrome, Edge or Firefox).

## Privacy, concretely

One rule: **nothing leaves the device until you have seen the exact text that will be sent and agreed, for that chat.**

Importing, counting and the whole full report make no request that carries anything from a chat. The chat lives in the browser's IndexedDB on your device.

The written report is the single exception, and it works like this:

1. Opening its screen asks the backend one question, "are you there?", with no body and nothing about the chat.
2. "Write my report" opens the consent screen. It renders the request object itself: the language; two names, which are `You` and `Them` unless you choose to send the real ones; the numbers (counts, dates, shares, reply times, message lengths, call minutes, how often each phrase on RUMU's list appears, five emoji each, and which safety topics came up and when; no word list and no message text); and the selected messages in full, at most 60, with phone numbers, e-mail addresses and links replaced by `[phone]`, `[email]` and `[link]`. Names written inside a message are not changed, which is why you read them first.
3. "Agree and send" sends exactly that text, once, to the one backend this build was made for. The backend passes it to the model provider (Anthropic) and stores nothing itself; the provider handles it under its own terms. The consent screen says both.
4. The agreement is remembered for that chat and that text only. If the text would differ (new language, other names), the app asks again.

This is tested rather than promised. The browser test, in Chromium, Firefox and WebKit, fails if the app sends anything to the backend before the written report is opened, anything but one bodiless health check before you agree, more than one `POST` per agreement, a body that is not byte for byte what the core builds for that chat, or any request to any other origin. The page's content security policy names its own origin and, when a backend is configured, exactly that one more; the test asks the browser to break it and checks that it refuses. With no backend configured, the code that sends is never created.

## How it is built

```
core/        @rumu/core     TypeScript, no DOM. Parsing, statistics, safety flags; the narrative
                            request, the narrator's prompt and the checker of what comes back.
app/         @rumu/app      React 18 + Vite. Screens, charts, storage, worker, service worker.
backend/     @rumu/backend  A Cloudflare Worker that holds the model key, and a dev server with
                            a deterministic fake narrator.
eval/        @rumu/eval     14 seeded fictional chats and a runner that scores a narrator.
design/      Tokens, base styles, brand marks, icons, mockups.
docs/        PRODUCT.md (every word the app says, in three languages), DESIGN-SYSTEM.md,
             ARCHITECTURE.md, BACKEND.md.
reference/   The original Python tool, frozen. The core must give the same numbers.
```

Two things are worth reading first.

**How the port is verified.** The Python tool generates golden files for 18 chats; the TypeScript core must reproduce its statistics and excerpts **byte for byte**, and CI regenerates the files with Python to make sure nobody edited them by hand. Getting there meant reproducing Python's rounding, string length, sort order and regular-expression behaviour where JavaScript differs. Every known difference is a named test.

**How the written report is kept honest.** The model must attach claims to every paragraph: a path into the numbers that were sent with the value it read there and whose number it is, or the id of a message with the words it quotes and who wrote them. `checkNarrative` runs on the device, against the device's own numbers, and drops any paragraph with a claim that is wrong or a number or quotation in its text that no claim covers. The backend never vouches for the text, so it does not have to be trusted. The evaluation plants ten kinds of fault in a fake narrator's answer and requires the checker to catch each on every chat, and it keeps the two faults the checker cannot see in plain view.

The app uses no UI kit, chart library, state library or router: the charts are hand-drawn SVG, the router is one small file, and the service worker is hand-written so that what it caches is easy to audit. Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [core/README.md](core/README.md), [docs/BACKEND.md](docs/BACKEND.md), [eval/README.md](eval/README.md).

## Run it

Needs Node 22.18 or later.

```bash
npm install
npm run dev -w app        # the app at http://localhost:5173, written report shown as unavailable
npm test                  # core, app, backend and eval tests
npm run typecheck
npm run build
npm run eval              # the narrator evaluation: prints a table, writes eval/results/
node app/tests/smoke.mjs  # the built app in Chromium, Firefox and WebKit (needs Playwright)
```

To try the written report without a model or a key, run the dev server (a fake narrator that builds a true report from the request) and tell the app where it is:

```bash
npm run dev -w backend                                      # http://127.0.0.1:8787
VITE_RUMU_API=http://127.0.0.1:8787 npm run dev -w app      # in a second terminal
```

`node backend/dev-server.mjs --mode wrong-number` (or `invented-quote`, `slow`, `rate_limited`, …) makes it misbehave on purpose, to see what the app withholds or says; the modes are listed in [docs/BACKEND.md](docs/BACKEND.md#developing). Deploying the real backend is described there too.

To check the core against Python (CI uses Python 3.13):

```bash
python3 reference/tools/make_golden.py && git diff --exit-code core/tests/golden
```

## Roadmap

1. **Foundation** (done): the core, the app shell, import, overview, safety, offline.
2. **The report in the app** (done): the full report on the device, and a model-written report checked against the numbers and the quotes, behind explicit consent.
3. **The reply helper** (next): paste what they sent, get three replies in your own voice.
4. **Product**: more chat sources, onboarding, history.
5. **Shipping**: the iOS app.

## Notes

- All chats in this repository are synthetic. Maya Ortiz and Leo Brandt do not exist.
- RUMU is for adults (17+). It matches words; it does not judge people, and it is not a substitute for professional help.
- Built by Hiroyuki Sen with Claude as a pair programmer; commits carry the co-author trailer.

MIT licence.
