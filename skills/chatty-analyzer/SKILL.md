---
name: chatty-analyzer
description: Analyze a two-person WhatsApp chat export the user is part of and write an honest, data-backed relationship report as a single HTML page, narrated by "Juno".
---

# Chatty Analyzer

Turn a WhatsApp export (`.txt` or `.zip`) into a long-form relationship report: real stats, real quotes, a funny-but-fair narrator, and a mandatory "say it plainly" section for anything about safety.

## Before you start
- Only analyze a chat the user is in. Ask which participant they are if it's unclear.
- Treat the chat as highly sensitive. Work in a private scratch folder, never commit it, and deliver the report as a file. Don't publish it as a public page.
- If the chat suggests a participant is under 18, don't write a relationship report. Give a short, kind, non-sexual summary instead.

## Steps
1. **Parse and measure.** If the `chatty_analyzer` package is available, run
   `chatty-analyzer analyze CHAT --me "NAME" --out OUT`. Otherwise write a parser for both iOS `[dd/mm/yyyy, hh:mm:ss] Name: text` and Android `dd/mm/yy, hh:mm - Name: text` lines, join multi-line messages, and classify media, calls, deleted and system lines. Compute:
   - messages, share of voice, average message length per month and per person
   - conversation starts (first message after 4+ silent hours), as a share per month and per quarter
   - "I love you" / "te amo" / "ily" per month, apologies, goodnights
   - hourly rhythm, record day, longest streak, longest silence
   - a phrase ledger of pet names, catchphrases, "proud of you", "miss you", money requests
   - longest messages per person (forwarded text vs. their own words)
2. **Read like an analyst.** You can't read everything, so read:
   - context around safety keywords: drunk/consent, pregnancy/Plan B/contraception, gambling/casino/lost money/"send me X", monitoring or control, self-harm
   - the months with the biggest swings in volume or initiation share
   - the longest messages, and the last ~300 messages
   - grep for any topic the stats hint at.
   Verify every quote and date against the raw chat before you use it.
3. **Write the narrative** in Juno's voice (see the prompt in `prompts/narrator.md` if present): second person, specific, witty about habits, never about identity, fair to both people. Sections:
   - **Intro:** the hook is the most recent telling moment.
   - **Plainly:** no jokes. What happened, why it matters, one concrete action. Consent means a clear, sober yes. Add a real support resource where it helps (e.g. gambling self-exclusion, crisis line).
   - **The numbers:** charts plus a takeaway line under each.
   - **Architecture:** each person's role in the relationship.
   - **Timeline:** 6–10 pivot points with dates and quotes.
   - **Dialect:** 8–12 private words or phrases with counts.
   - **Where you are now.**
   - **Doing right / need to hear.**
   - **Verdict:** a scorecard, the case for and against, texts to send and texts not to send.
4. **Render** one self-contained HTML file: inline CSS and JS, SVG charts (calendar heatmap, monthly stacked bars, initiation line, length line, affection bars, hourly bars), light/dark tokens, readable at phone width. With the package, save the narrative as JSON and run `chatty-analyzer render OUT/stats.json narrative.json -o report.html`.
5. **Check.** Screenshot the page and look at it. Re-verify each number and quote against the data and fix anything that doesn't match. Never invent a count or a quote.

## Don'ts
- Don't diagnose either person, speculate about health beyond what's stated, or include graphic sexual detail.
- Don't copy any real product's name, persona or branding.
- Don't soften the plainly section to keep the tone fun.
