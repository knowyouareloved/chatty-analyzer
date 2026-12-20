#!/usr/bin/env python3
"""Write the golden files the TypeScript core is tested against.

Runs the FROZEN Python tool (reference/chatty_analyzer) on a set of chats and writes what it
says into core/tests/golden/:

  chats/<name>.txt|.zip   the synthetic chats (made by the seeded generator in golden_chats.py; fictional)
  <name>.stats.json       stats.compute(...) as compact JSON
  <name>.excerpts.txt     excerpts.build(...)
  manifest.json           one entry per case: chat file, date order, "me", a digest of the parse
  patterns.json           the reference's phrase patterns, so the copies in core/ cannot drift

The vitest suite core/tests/golden.test.ts compares JSON.stringify(computeStats(...)) and
buildExcerpts(...) with these files byte for byte. CI runs this script again and fails if the
committed files differ.

    python3 reference/tools/make_golden.py

Only the standard library is used, and the random numbers come from a small generator
defined in golden_chats.py, so the output does not depend on the Python version.

One normalisation, named in core/tests/divergence.test.ts: Python's json writes a float that
is a whole number as "13.0"; JavaScript has one number type and writes "13". Whole floats are
therefore written as integers here. No other value is touched.
"""
from __future__ import annotations
import hashlib, json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "reference"))
from chatty_analyzer import excerpts, parse, stats  # noqa: E402
sys.path.insert(0, str(Path(__file__).resolve().parent))
from golden_chats import EXTENSION, GENERATED  # noqa: E402

OUT = ROOT / "core" / "tests" / "golden"
CHATS = OUT / "chats"

# name -> (chat path relative to the repo or a generator function, dayfirst, me)
CASES: list[tuple[str, object, bool, str | None]] = [
    ("sample", "reference/examples/sample_chat.txt", True, None),
    ("sample-me", "reference/examples/sample_chat.txt", True, "Leo Brandt"),
    # Leo is already the second most active, so "me = Leo" changes nothing; this one swaps A and B.
    ("sample-me-swapped", "reference/examples/sample_chat.txt", True, "Maya Ortiz"),
    *GENERATED,
]


def whole_floats_to_int(value):
    """13.0 -> 13 (see the module docstring); everything else unchanged."""
    if isinstance(value, float) and value == int(value):
        return int(value)
    if isinstance(value, dict):
        return {k: whole_floats_to_int(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [whole_floats_to_int(v) for v in value]
    return value


def dump(value) -> str:
    """Compact JSON with the separators and escaping of JavaScript's JSON.stringify."""
    return json.dumps(whole_floats_to_int(value), ensure_ascii=False, separators=(",", ":"))


def digest(msgs) -> str:
    """A fingerprint of the parsed messages: time, sender, kind and text of every message."""
    h = hashlib.sha256()
    for m in msgs:
        h.update("\x1f".join((m.time.isoformat(), m.sender, m.kind, m.text)).encode("utf-8"))
        h.update(b"\x1e")
    return h.hexdigest()


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(text.encode("utf-8"))


def main() -> None:
    manifest = []
    for name, source, dayfirst, me in CASES:
        if callable(source):
            rel = f"core/tests/golden/chats/{name}.{EXTENSION[name]}"
            data = source()
            (ROOT / rel).parent.mkdir(parents=True, exist_ok=True)
            (ROOT / rel).write_bytes(data if isinstance(data, bytes) else data.encode("utf-8"))
        else:
            rel = source
        msgs = parse.parse(str(ROOT / rel), dayfirst=dayfirst)
        s = stats.compute(msgs, me=me)
        write(OUT / f"{name}.stats.json", dump(s))
        write(OUT / f"{name}.excerpts.txt", excerpts.build(msgs, s))
        manifest.append({"name": name, "chat": rel, "dateOrder": "dmy" if dayfirst else "mdy", "me": me,
                         "messages": len(msgs), "digest": digest(msgs)})
    write(OUT / "manifest.json", json.dumps(manifest, ensure_ascii=False, indent=1) + "\n")
    patterns = {"AFFECTION": stats.AFFECTION, "APOLOGY": stats.APOLOGY, "LEXICON": stats.LEXICON,
                "SAFETY_FLAGS": stats.SAFETY_FLAGS, "STOP": sorted(stats.STOP), "EMOJI": stats.EMOJI.pattern,
                "INIT_GAP_H": stats.INIT_GAP_H}
    write(OUT / "patterns.json", json.dumps(patterns, ensure_ascii=False, indent=1) + "\n")
    print(f"wrote {len(manifest)} cases to {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
