"""Render stats.json + narrative.json into one self-contained HTML report."""
from __future__ import annotations
import html, json, re
from pathlib import Path
from jinja2 import Environment, FileSystemLoader, select_autoescape
from markupsafe import Markup
from .stats import INIT_GAP_H

TPL = Path(__file__).parent / "templates"

def md(text: str) -> Markup:
    """Tiny, safe markdown: escape everything, then allow **bold** and *italic*."""
    t = html.escape(str(text))
    t = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", t)
    t = re.sub(r"(?<!\*)\*(?!\*)(.+?)\*", r"<em>\1</em>", t)
    return Markup(t)

def render(stats: dict, narrative: dict) -> str:
    env = Environment(loader=FileSystemLoader(TPL), autoescape=select_autoescape(["html", "j2"]))
    env.filters["md"] = md
    tot = stats["totals"]["text"]; all_ = sum(tot.values()) or 1
    names = stats["people"]
    safe_json = lambda o: Markup(json.dumps(o, ensure_ascii=False).replace("</", "<\\/"))
    return env.get_template("report.html.j2").render(
        s=stats, n=narrative, names=names, gap=INIT_GAP_H,
        share={k: round(100 * tot.get(k, 0) / all_) for k in "AB"},
        css=Markup((TPL / "report.css").read_text()), js=Markup((TPL / "report.js").read_text()),
        stats_json=safe_json(stats), names_json=safe_json(names))
