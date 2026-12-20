# Chatty Analyzer (the original Python tool)

> This is the command-line tool RUMU grew out of. It is kept here unchanged as the reference the TypeScript core is tested against. See the [RUMU README](../README.md).

**Turn a WhatsApp chat export into an honest, data-backed relationship report.** It's funny where it can be, blunt where it has to be, and it runs entirely on your machine.

![Sample report header](hero.png)

Paid "AI reads your texts" apps send your most private conversations to someone else's server and hand back a vibe. Chatty Analyzer does it differently:

- **Local-first.** Parsing, stats and charts run on your laptop. The chat never leaves unless you choose to send excerpts to an LLM.
- **Numbers before opinions.** Every claim in the report has to come from a computed stat or a real quote.
- **Safety by design.** Anything about consent, sexual health, gambling, control or crisis gets surfaced first and goes into a no-jokes "say it plainly" section.
- **Bilingual.** Phrase counts and safety flags work in English and Spanish (including Mexican and Spain Spanish slang and stretched spellings like "te amooo"), and quotes can carry inline translations.

[**→ Open the sample report**](examples/sample_report.html) (built from a fully fictional chat between "Maya" and "Leo")

## How it works

```
chat.txt / .zip ──► parse ──► stats.json ──────────────┐
                        └──► excerpts.md ──► LLM ──► narrative.json ──► render ──► report.html
                                (pivots, safety flags,     (Juno persona,
                                 long messages, recent)     prompts/narrator.md)
```

1. **Parse.** Handles iOS (`[dd/mm/yyyy, hh:mm:ss] Name: …`) and Android (`dd/mm/yy, h:mm PM - Name: …`) exports, multi-line messages, media, calls and deleted messages.
2. **Measure.** Share of voice, who starts conversations (first message after 4h of silence), message length over time, "I love you" frequency in several languages, hour-of-day rhythm, streaks, silences, and a per-person phrase ledger.
3. **Select.** A 100k-message chat doesn't fit in a context window, so `excerpts.py` picks what a human analyst would read: safety-flagged moments, the months with the biggest swings, the longest messages, and the most recent 300 messages.
4. **Write.** An LLM reads `stats.json` and `excerpts.md` under the narrator prompt and returns structured JSON, never raw HTML.
5. **Render.** Jinja2 builds one self-contained HTML file with interactive SVG charts (calendar heatmap, monthly volume, initiation share, message length, affection, hourly rhythm), light/dark mode, and mobile layout. All LLM text is HTML-escaped.

![Charts](charts.png)

## Quick start

```bash
pip install -e ".[dev]"

# 1. Analyze (WhatsApp → chat → ⋮ → More → Export chat → Without media)
chatty-analyzer analyze "WhatsApp Chat - Sam.zip" --me "Your Name" --out out/

# 2. Give out/prompt.md + out/stats.json + out/excerpts.md to Claude (or any LLM)
#    and save its JSON answer as out/narrative.json

# 3. Render
chatty-analyzer render out/stats.json out/narrative.json -o out/report.html
```

Try it with the bundled fiction:

```bash
chatty-analyzer analyze examples/sample_chat.txt --me "Leo Brandt" --out out/
chatty-analyzer render out/stats.json examples/sample_narrative.json -o out/report.html
```

### As a Claude skill

`skills/chatty-analyzer/SKILL.md` packages the whole workflow so Claude can run it end to end: parse, compute, read the excerpts, write the narrative in Juno's voice, render, and check its own claims against the data.

## Project layout

| Path | What it does |
|---|---|
| `chatty_analyzer/parse.py` | WhatsApp iOS/Android parser, message classification |
| `chatty_analyzer/stats.py` | All metrics, the phrase ledger, safety-flag patterns |
| `chatty_analyzer/excerpts.py` | Pivot detection and excerpt selection for the LLM |
| `chatty_analyzer/render.py` | Jinja2 renderer with a tiny, escaped markdown filter |
| `chatty_analyzer/templates/` | Report template, CSS and chart JS (no chart libraries) |
| `prompts/narrator.md` | The Juno persona, safety rules and output JSON schema |
| `examples/` | Fictional sample chat, its generator, a narrative and a rendered report |
| `tests/` | Parser formats, stats, excerpt flags, HTML escaping, CLI end-to-end |

## Ethics

- Only analyze conversations **you're part of**, and remember the other person never agreed to be analyzed. Keep reports private.
- `.gitignore` blocks `*.txt`, `*.zip` and `*.html` (except the fictional examples) so a real chat can't be committed by accident.
- The report is a mirror, not a diagnosis. If something in it is about safety, talk to someone you trust or a professional.

## Roadmap

- [x] Spanish phrase ledger and safety flags, translated quote bubbles, love-vs-fight comparison chart
- [ ] iMessage (`chat.db`) and Telegram JSON importers
- [ ] Group-chat roles (the planner, the ghost, the hype person)
- [ ] Reply-latency distributions per person
- [ ] One-command mode that calls the Anthropic API directly

## License

MIT
