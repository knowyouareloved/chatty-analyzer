"""Pick the slices of a long chat a writer should actually read.

A 100k-message chat doesn't fit in any context window. Instead of sampling at random, we surface:
  * pivot months  - biggest swings in volume, initiation share or message length
  * safety flags  - context around consent, sexual health, money/gambling, control, crisis keywords
  * long messages - where people put their real feelings
  * the last 300 messages - "where you are right now"
"""
from __future__ import annotations
import re
from .parse import Message
from .stats import SAFETY_FLAGS

def _fmt(m: Message, key: dict) -> str:
    return f"{m.time:%Y-%m-%d %H:%M} {key[m.sender]}: {m.text.replace(chr(10), ' / ')}"

def pivots(stats: dict, top: int = 4) -> list[dict]:
    ms = stats["months"]; mon = stats["monthly"]; out = []
    active = {m: sum(1 for d in stats["daily"] if d.startswith(m)) for m in ms}
    ms = [m for m in ms if active[m] >= 10]  # ignore partial months at the edges
    for prev, cur in zip(ms, ms[1:]):
        def vol(m): return sum(mon[m]["count"].values())
        def share(m):
            i = mon[m]["init"]; t = sum(i.values())
            return i.get("B", 0) / t if t else 0.5
        v0, v1 = vol(prev), vol(cur)
        if v0 < 50:
            continue
        out.append({"month": cur, "volume_change": round((v1 - v0) / v0, 2),
                    "b_init_share_change": round(share(cur) - share(prev), 2)})
    out.sort(key=lambda d: abs(d["volume_change"]) + 2 * abs(d["b_init_share_change"]), reverse=True)
    return out[:top]

def build(msgs: list[Message], stats: dict, window: int = 12, per_flag: int = 6) -> str:
    key = {stats["people"]["A"]: "A", stats["people"]["B"]: "B"}
    msgs = [m for m in msgs if m.sender in key and m.kind == "text"]
    lines = [f"# Excerpts for the writer\nA = {stats['people']['A']}, B = {stats['people']['B']}\n"]

    lines.append("## Safety-relevant moments (read these first, handle with care)")
    for flag, rg in SAFETY_FLAGS.items():
        hits = [i for i, m in enumerate(msgs) if re.search(rg, m.text.lower())]
        if not hits:
            continue
        lines.append(f"\n### {flag} ({len(hits)} hits, showing up to {per_flag})")
        shown, last = 0, -10**9
        for i in hits:
            if i - last < window or shown >= per_flag:
                continue
            seg = msgs[max(0, i - window // 2): i + window // 2]
            lines.append("\n".join(_fmt(m, key) for m in seg) + "\n---")
            shown += 1; last = i

    lines.append("\n## Pivot months (biggest swings)")
    for p in pivots(stats):
        lines.append(f"\n### {p['month']}  volume {p['volume_change']:+.0%}, B's share of starts {p['b_init_share_change']:+.0%}")
        seg = [m for m in msgs if m.time.strftime("%Y-%m") == p["month"]]
        long_ones = sorted(seg, key=lambda m: -len(m.text))[:8]
        lines += [_fmt(m, key) for m in sorted(long_ones, key=lambda m: m.time)]

    lines.append("\n## Longest messages overall")
    for m in sorted(sorted(msgs, key=lambda m: -len(m.text))[:12], key=lambda m: m.time):
        lines.append(_fmt(m, key)[:1500])

    lines.append("\n## Where they are right now (last 300 messages)")
    lines += [_fmt(m, key) for m in msgs[-300:]]
    return "\n".join(lines)
