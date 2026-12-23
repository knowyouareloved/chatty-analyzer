# RUMU

**A private texting coach that knows your actual chat.** Open a conversation you exported and get an honest read of it, numbers first. Paste a message you do not know how to answer and get three drafts that sound like you, or a plain word when it is better not to write.

The chat is read and counted on your own device. Two features use a language model, and nothing goes to it before you have seen what would be sent and agreed.

<p>
  <img src="docs/screens/overview.png" alt="The overview of the sample chat: a safety card first, then the number of messages and how they split between the two people" width="250">
  <img src="docs/screens/reply.png" alt="The reply helper: which chat it is from, their message, and four tones to choose from" width="250">
  <img src="docs/screens/reply-drafts.png" alt="Three drafts, each with the reason for it, a copy button, and the buttons 'Sounds like me' and 'Not like me'" width="250">
</p>
<p>
  <img src="docs/screens/reply-preview.png" alt="The page before sending: where the text would go, who keeps it, and every part with its own switch" width="250">
  <img src="docs/screens/reply-stop.png" alt="The stop coach: 'They said no.' It says why there are no drafts and what one can do instead" width="250">
  <img src="docs/screens/report-balance.png" alt="The Balance screen of the full report, with who writes more and each one's share month by month" width="250">
</p>

<sub>All chats are made up. The three drafts were written by hand and passed the app's real checker: no real model has drafted a reply yet.</sub>

RUMU stands for "rizz up, money up". It began as a [Python command-line tool](reference/README.md) and is now a web app that installs and works offline, with an iOS project around it. For people aged 18 and over, in English, Spanish and Japanese.

## What it does

**Reads a chat.** Exports from WhatsApp, LINE, Instagram (JSON) and Telegram (JSON), between two people. A file with many chats becomes a list to pick from, and a newer export is added to the chat you already have. An overview, then four screens: who writes and who starts, when you talk and the silences, affectionate words over time, the words you use. Every chart has a sentence and a table. A chart with too little behind it is replaced by a sentence saying so.

**Helps with a reply.** Paste their message or pick a screenshot, choose a tone, and get three drafts. RUMU counts how you write (length, punctuation, emoji, phrases) and finds moments when they wrote something similar. Each draft says why it is there and what it rests on. It works without a chat too, only not in your voice. No draft is called the best one, there is no score, and nothing is said about what the other person feels.

**Says when to stop.** Before any request exists, the device checks the message. If they said no, asked for space, are not sober, have not answered, or if anything suggests somebody under 18, there are no drafts: the coach says why, and what to do instead. There is no "continue anyway". In a crisis it says to talk to a person. It works by matching words, and it misses: see [Limits](#limits).

**Writes a report, if you want one.** A language model writes a few paragraphs. The device checks every number and every quotation in them against the chat and withholds what does not hold.

**Leaves you in charge.** A history of what was written, a copy of all your data in one readable file that can be brought back, agreements you can withdraw, and one button that deletes everything. No account, no analytics, no ads.

## Privacy, concretely

1. Importing, counting, the full report, the stop coach and the earlier moments run on the device and send nothing.
2. The page before sending is not a description of the request. It **is** the request, part by part, and you can take parts out. Phone numbers, e-mail addresses, links and account names are replaced by marks; that can miss one, which is why you read it first.
3. One press sends it once, to the one server this build was made for. The server passes it to the model provider (Anthropic), returns the answer and keeps neither. The provider handles it under its own terms.
4. You can let RUMU skip that page for one chat. It comes back by itself when a serious topic is near or the stop coach is in doubt. A screenshot is always asked about.

This is tested, not promised. In Chromium, Firefox and WebKit the browser tests fail if anything is sent before you agree, if one press sends twice, if a body differs by a byte from what the page showed, or if any other address is contacted. The page's content security policy tells the browser to refuse the same things. Without a server configured, the code that sends is never created.

## Limits

The short list; [all of them are here](docs/ARCHITECTURE.md#known-limits).

- **No real model has been connected yet.** Reports, drafts and screenshots have only been produced by deterministic fakes. The first deployment has a [step-by-step guide](docs/BACKEND.md#deploy-it-today) and a list of what to check. Until then the default build says that these parts are unavailable, and why.
- **The iOS app has never been compiled.** There was no Mac. [docs/SHIPPING.md](docs/SHIPPING.md) goes from here to the App Store one action at a time, and says what only a Mac or a phone can show.
- **The stop coach missed about half of the sentences it had never seen** (170 of 366: refusals, ages, crises in three languages) and stopped 4% of hard everyday ones by mistake (14 of 336). When it is in doubt it asks, which halves the misses again. The model may say stop as well; how well it does is unknown. The app tells people that a no can be missed.
- **The check of the drafts catches plain manipulation, not subtle wording.** The prompt has to hold the rest.
- LINE exports are read from published descriptions of the format; Instagram, Telegram and WhatsApp with year-first dates from what is generally known of theirs, not from documentation. None of the four has met a real file.
- No native speaker has checked the Spanish and the Japanese ([what to look at first](docs/NATIVE-READER.md)), and no lawyer the [legal pages](store/pages).

## How it is built

```
core/        TypeScript, no DOM, no network. Parsing, statistics, style and evidence, the stop
             coach, the requests, the prompts, and the checkers of what comes back.
app/         React 18 + Vite. Screens, charts, storage, worker, service worker.
backend/     A Cloudflare Worker that holds the model key, and a dev server with fakes.
eval/        Seeded fictional chats, the scores, and the studies behind each method.
native/      The iOS shell and its share extension.
store/       App Store texts, screenshots, privacy policy, terms, and their proofs.
design/      Tokens, components, brand, icons, mockups.
docs/        See below.
reference/   The original Python tool, frozen. The core must give the same numbers.
```

Three things are worth reading first:

- **The port is held to the original.** The Python tool generates golden files for 18 chats, and the TypeScript core must reproduce its statistics byte for byte. Every known difference is a named test.
- **A model's answer is evidence, not truth.** It has to say what each paragraph and each draft rests on. The device checks that against what was sent and shows only what holds; the server never vouches for anything.
- **A method stays only if it beats something simple.** How a person writes, which earlier moments are similar, how certain a count is, when to stop: each was compared with a baseline, and the results are committed with their sample sizes, the bad ones included ([eval/README.md](eval/README.md)).

No UI kit, chart library, state library or router. The core has one runtime dependency, the app two.

| Read | For |
| --- | --- |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How it fits together, 34 decisions with their reasons, every known limit |
| [docs/PRODUCT.md](docs/PRODUCT.md) | Every word the app says in three languages, its voice, and the lines it will not cross |
| [docs/DESIGN-SYSTEM.md](docs/DESIGN-SYSTEM.md) | Colours with measured contrast, type, components, charts |
| [docs/ACCESSIBILITY.md](docs/ACCESSIBILITY.md) | What was checked, how, and what only a person with a phone can check |
| [docs/BACKEND.md](docs/BACKEND.md) | The server: privacy, costs, deployment |
| [docs/SHIPPING.md](docs/SHIPPING.md) | The owner's checklist to the App Store |
| [docs/FREE-AND-PAID.md](docs/FREE-AND-PAID.md) | What a paid version could and must not be. Nothing of it is built |
| [store/README.md](store/README.md) | What the App Store asks for |

## Run it

Needs Node 22.18 or later.

```bash
npm install
npm run dev -w app        # http://localhost:5173, without a writing service
npm test                  # core, app, backend, eval and the checks of the iOS project
npm run typecheck
npm run build
npm run eval              # the evaluation: prints tables, writes eval/results/
npm run studies -w eval -- safety   # one study: style, evidence, moments, safety or doubt
node app/tests/smoke.mjs  # the built app in Chromium, Firefox and WebKit (needs Playwright)
```

To see drafts and reports without a model or a key, start the fakes in a second terminal:

```bash
npm run dev -w backend                                      # http://127.0.0.1:8787
VITE_RUMU_API=http://127.0.0.1:8787 npm run dev -w app
```

`node backend/dev-server.mjs --mode forbidden-tactic` (or `wrong-number`, `model-stop`, `rate_limited`, …) makes the fakes misbehave on purpose, to see what the app withholds and what it says. The modes are listed in [docs/BACKEND.md](docs/BACKEND.md#developing).

## Notes

- All chats in this repository are synthetic. None of the people in them exist.
- RUMU matches words and counts them. It does not judge people, and it is not a substitute for professional help. If someone is in danger, call your local emergency number.
- Built by Hiroyuki Sen with Claude as a pair programmer; commits carry the co-author trailer.

MIT licence.
