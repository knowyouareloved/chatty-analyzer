import json, pathlib, subprocess, sys
from chatty_analyzer import parse, stats, excerpts, render

ROOT = pathlib.Path(__file__).parent.parent
SAMPLE = ROOT / "examples" / "sample_chat.txt"

def write(tmp_path, text):
    p = tmp_path / "chat.txt"; p.write_text(text, encoding="utf-8"); return str(p)

def test_ios_and_android_formats(tmp_path):
    ios = write(tmp_path, "[09/11/2024, 20:52:13] Ana: hi\n[09/11/2024, 20:53:01] Ben: hey\nsecond line\n")
    msgs = parse.parse(ios)
    assert [m.sender for m in msgs] == ["Ana", "Ben"] and msgs[1].text == "hey\nsecond line"
    andr = write(tmp_path, "9/11/24, 8:52 PM - Ana: hi\n9/11/24, 8:53 PM - Ben: <Media omitted>\n")
    msgs = parse.parse(andr)
    assert msgs[0].time.hour == 20 and msgs[1].kind == "media"

def test_us_month_first(tmp_path):
    p = write(tmp_path, "[12/31/2024, 10:00:00] Ana: nye\n[01/01/2025, 00:01:00] Ben: hny\n")
    assert parse.parse(p, dayfirst=False)[0].time.month == 12

def test_stats_on_sample():
    s = stats.compute(parse.parse(str(SAMPLE)), me="Leo Brandt")
    assert s["people"] == {"A": "Maya Ortiz", "B": "Leo Brandt"}
    assert s["totals"]["messages"] > 5000
    assert s["lexicon"]["not that deep"].get("B", 0) > s["lexicon"]["not that deep"].get("A", 0)
    assert s["totals"]["longest_silence_days"] >= 4

def test_excerpts_flag_money():
    msgs = parse.parse(str(SAMPLE)); s = stats.compute(msgs, me="Leo Brandt")
    assert "lost 400 on the match" in excerpts.build(msgs, s)

def test_render_escapes_html():
    s = json.loads((ROOT / "examples" / "sample_stats.json").read_text())
    n = json.loads((ROOT / "examples" / "sample_narrative.json").read_text())
    n["intro"].append({"type": "p", "text": "<script>alert(1)</script> **bold**"})
    out = render.render(s, n)
    assert "<script>alert(1)" not in out and "&lt;script&gt;" in out and "<strong>bold</strong>" in out

def test_cli_end_to_end(tmp_path):
    run = lambda *a: subprocess.run([sys.executable, "-m", "chatty_analyzer.cli", *a], cwd=ROOT, check=True, capture_output=True)
    run("analyze", str(SAMPLE), "--me", "Leo Brandt", "--out", str(tmp_path))
    run("render", str(tmp_path / "stats.json"), str(ROOT / "examples" / "sample_narrative.json"), "-o", str(tmp_path / "r.html"))
    assert (tmp_path / "r.html").stat().st_size > 20000
