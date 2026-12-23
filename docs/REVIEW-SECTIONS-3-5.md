# Review of sections 3 to 5

The reply helper, the product around it, and the App Store material were built in December 2026 by four AI
sessions (core, platform, app, product), directed by Hiroyuki Sen. They worked on one trunk, objected to each
other's plans before building, and reviewed each other's work after each section. Then three other sessions, which
had not written any of it, tried to break it: PRIVACY, PROOF and FLOW. This file keeps what those three found.
Nobody outside the project has reviewed the code, the safety rules, the legal pages or the Spanish and Japanese.

## Found and fixed

**A person could have been harmed by advice**
- "how old are you?" answered with "16" still led to drafts, as did a note saying "she's 16 but mature".
- Two spaces, a line break, italics or an invisible character inside "leave me alone", "I'm 15" or "I want to die"
  got past the rules.
- Pasting an old message again hid that three tries had already gone unanswered.
- A draft's reason could mix up two counts, or quote words nobody wrote.

**Private data left, or stayed**
- After "Delete everything", the browser's own files still held the other person's name (from page titles), the
  pasted message and the note. A test now searches a real profile on disk, in three engines.
- Going back from the drafts, changing the message and going forward again could send the new text without a preview.
- Mentions, invisible characters, unusual number spacing, IBANs and full-width addresses passed the masks.
- Cancel during an import still stored the chat; numbers could be stored after their chat was deleted.
- On an iPhone, "Delete everything" said "done" although shared files were left. It now deletes what it can and says
  what is left.

**Something false was shown, or a message was lost**
- Bringing a newer export could double every photo, or replace the wrong message.
- WhatsApp files with "10:05 a. m." gave no messages.
- The privacy policy left out three things that go with a reply.
- "Written on" showed yesterday's date until 9:00 in Japan.

**Smaller:** numbers that broke over two lines in a wide font (found by CI), and empty desktop tiles after a full-page
capture, which the first fix for that had caused; one home could use up the day's budget over IPv6; a Firefox
service-worker error, cured at its cause; four places where the owner's guides would have left a beginner stuck.

## Attacked and held
- 192 requests with every combination of parts switched on and off, in three engines: each equal to its preview, byte
  for byte, and to no other address.
- 11 kinds of overlapping exports, 60 rounds each: no message lost or doubled after the fixes.
- 2,000 requests at once against the daily budget, with failures and midnight in between: never over.
- Upgrades from the real builds of sections 1 and 2, with two tabs open.

## What stays true
- **The stop coach misses a lot.** On sentences it had not seen, it missed 170 of 366 indirect refusals, requests for
  space, ages and crises (46%; at most 51% without near-repeats), among them 24 of 36 indirect crises. The question
  "could this be a no?" roughly halves the misses. The app says that it can miss a no.
- Subtle manipulation in a draft passes the checker: 48 of 54.
- One soft sign of being under 18 in an old message closes replies for that chat for years. That is deliberate until
  the owner decides otherwise.
- No real model, Cloudflare deployment, iPhone, screen reader, or Instagram, Telegram or LINE export was used.
- With 500,000 messages the browser needs 0.7 to 1.5 GB more memory.
