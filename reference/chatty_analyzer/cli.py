"""Command line: `chatty-analyzer analyze` then `chatty-analyzer render`."""
from __future__ import annotations
import argparse, json, sys
from pathlib import Path
from . import parse, stats, excerpts, render, __version__

def cmd_analyze(a):
    msgs = parse.parse(a.chat, dayfirst=not a.monthfirst)
    if not msgs:
        sys.exit("No messages found. Is this a WhatsApp .txt or .zip export?")
    s = stats.compute(msgs, me=a.me)
    out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
    (out / "stats.json").write_text(json.dumps(s, ensure_ascii=False, indent=1))
    (out / "excerpts.md").write_text(excerpts.build(msgs, s))
    prompt = (Path(__file__).parent.parent / "prompts" / "narrator.md")
    if prompt.exists():
        (out / "prompt.md").write_text(prompt.read_text())
    p = s["people"]; t = s["totals"]
    print(f"Parsed {t['messages']:,} messages between {p['A']} (A) and {p['B']} (B, the reader).")
    print(f"Wrote {out/'stats.json'}, {out/'excerpts.md'}" + (f", {out/'prompt.md'}" if prompt.exists() else ""))
    print("Next: give prompt.md + stats.json + excerpts.md to an LLM, save its JSON as narrative.json, then run `chatty-analyzer render`.")

def cmd_render(a):
    s = json.loads(Path(a.stats).read_text())
    n = json.loads(Path(a.narrative).read_text())
    Path(a.out).write_text(render.render(s, n), encoding="utf-8")
    print(f"Report written to {a.out}")

def main(argv=None):
    ap = argparse.ArgumentParser(prog="chatty-analyzer", description="Turn a chat export into an honest relationship report.")
    ap.add_argument("--version", action="version", version=__version__)
    sub = ap.add_subparsers(required=True)
    an = sub.add_parser("analyze", help="parse a chat, compute stats, pick excerpts")
    an.add_argument("chat"); an.add_argument("--me", help="your name exactly as it appears in the chat")
    an.add_argument("--out", default="out"); an.add_argument("--monthfirst", action="store_true", help="US-style MM/DD dates")
    an.set_defaults(fn=cmd_analyze)
    rn = sub.add_parser("render", help="build the HTML report")
    rn.add_argument("stats"); rn.add_argument("narrative"); rn.add_argument("-o", "--out", default="report.html")
    rn.set_defaults(fn=cmd_render)
    a = ap.parse_args(argv); a.fn(a)

if __name__ == "__main__":
    main()
