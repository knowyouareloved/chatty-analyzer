# RUMU

**A private texting coach that knows your actual chat.** Export a WhatsApp or LINE conversation, open it in RUMU, and get an honest read of it, numbers first. The chat is read on your own device and is never uploaded.

<p>
  <img src="docs/screens/first-run.png" alt="RUMU's first screen: what stays on this device, and the age confirmation" width="260">
  <img src="docs/screens/overview.png" alt="The overview of the sample chat: a safety card first, then 11,739 messages split 41% and 59%" width="260">
  <img src="docs/screens/overview-dark.png" alt="The same overview in dark mode" width="260">
</p>

RUMU stands for "rizz up, money up". It started as [Chatty Analyzer](reference/README.md), a Python command-line tool, and is being rebuilt as an app in five sections. **This is section 1: the foundation.** The reply helper and the written report come next (see [Roadmap](#roadmap)).

## What works today

- **Import** a WhatsApp export (iOS or Android, `.txt` or `.zip`) or a LINE export, by file, drag and drop, or paste. A sample chat is built in.
- **Overview**: share of voice, days active, longest streak and silence, typical reply time for each person, who starts conversations, busiest day, late-night share, and two charts (per month, per hour), each with a table alternative.
- **Safety first**: if the chat mentions consent, control, self-harm, gambling or drugs, a plain card appears above every number. It never jokes and never quotes messages.
- **English, Spanish and Japanese**, in the interface and in what the analysis recognises.
- **Installable and offline**: add it to a phone's home screen; it works with no connection.
- **Delete everything** in one step. Storage is then empty.

## What is not here yet

- No reply suggestions and no written report. Those need a language model and arrive in sections 2 and 3.
- No App Store build. The iOS wrap is section 5.
- **The LINE parser has not been checked against a real export.** It is written from published descriptions of the format and tested on synthetic files.
- A WhatsApp export from a phone set to Japanese (year-first dates) is not read yet; LINE in Japanese is.
- Needs Safari 16.4 or later (or any current Chrome, Edge or Firefox).

## Privacy, concretely

Section 1 makes no network request that carries chat content, and there is no server to send it to. This is tested rather than promised: the browser test fails if the app makes any request to another origin, or any request that is not a plain `GET` for its own files, while a chat is imported, analysed, reloaded and deleted. The page also carries a content security policy that lets the browser refuse any request to another origin. The chat lives in the browser's IndexedDB on your device and nowhere else.

When model-written features arrive, they will send only selected excerpts, only after an explicit choice, and the app will say exactly what is sent.

## How it is built

```
core/        @rumu/core  TypeScript, no DOM. Parsing, statistics, safety flags, excerpts.
app/         @rumu/app   React 18 + Vite. Screens, storage, worker, service worker.
design/      Tokens, base styles, brand marks, icons, mockups.
docs/        PRODUCT.md (every word the app says, in three languages),
             DESIGN-SYSTEM.md, ARCHITECTURE.md.
reference/   The original Python tool, frozen. The core must give the same numbers.
```

The part worth reading first is how the port is verified. The Python tool generates golden files for 18 chats; the TypeScript core must reproduce its statistics and excerpts **byte for byte**, and CI regenerates the files with Python to make sure nobody edited them by hand. Getting there meant reproducing Python's rounding, string length, sort order and regular-expression behaviour where JavaScript differs. Every known difference is a named test. Details: [core/README.md](core/README.md) and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

The app uses no UI kit, chart library, state library or router: the charts are hand-drawn SVG, the router is one small file, and the service worker is hand-written so that what it caches is easy to audit.

## Run it

Needs Node 22 or later.

```bash
npm install
npm run dev -w app        # the app at http://localhost:5173
npm test                  # core and app unit tests
npm run typecheck
npm run build
node app/tests/smoke.mjs  # the built app in Chromium, Firefox and WebKit (needs Playwright)
```

To check the core against Python (CI uses Python 3.13):

```bash
python3 reference/tools/make_golden.py && git diff --exit-code core/tests/golden
```

## Roadmap

1. **Foundation** (this): the core, the app shell, import, overview, safety, offline.
2. **The report in the app**, with a model-written narrative checked against the numbers.
3. **The reply helper**: paste what they sent, get three replies in your own voice.
4. **Product**: more chat sources, onboarding, history.
5. **Shipping**: the iOS app.

## Notes

- All chats in this repository are synthetic. Maya Ortiz and Leo Brandt do not exist.
- RUMU is for adults (17+). It matches words; it does not judge people, and it is not a substitute for professional help.
- Built by Hiroyuki Sen with Claude as a pair programmer; commits carry the co-author trailer.

MIT licence.
