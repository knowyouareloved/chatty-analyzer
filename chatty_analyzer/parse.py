"""Parse WhatsApp chat exports (iOS and Android formats) into message records."""
from __future__ import annotations
import re, zipfile, io, datetime as dt
from dataclasses import dataclass

@dataclass
class Message:
    time: dt.datetime
    sender: str
    text: str
    kind: str = "text"   # text | media | call | deleted | system

# iOS:     [09/11/2024, 20:52:13] Name: text
# Android: 09/11/2024, 20:52 - Name: text   (also 9/11/24, 8:52 PM - Name: text)
IOS = re.compile(r'^‎?\[(\d{1,2})/(\d{1,2})/(\d{2,4}),? (\d{1,2}):(\d{2})(?::(\d{2}))?\s?([AaPp][Mm])?\] ([^:]+): (.*)$')
AND = re.compile(r'^‎?(\d{1,2})/(\d{1,2})/(\d{2,4}),? (\d{1,2}):(\d{2})(?::(\d{2}))?\s?([AaPp][Mm])? - ([^:]+): (.*)$')
SYSTEM_HINTS = ("end-to-end encrypted", "created group", "changed the subject", "added", "left", "security code")

def _classify(text: str) -> str:
    t = text.lower().replace("‎", "")
    if "omitted" in t or "<media omitted>" in t or "<attached:" in t:
        return "media"
    if "voice call" in t or "video call" in t or "group call" in t:
        return "call"
    if "this message was deleted" in t or "you deleted this message" in t:
        return "deleted"
    if "end-to-end encrypted" in t:
        return "system"
    return "text"

def _read_text(path: str) -> str:
    if path.endswith(".zip"):
        with zipfile.ZipFile(path) as z:
            name = next(n for n in z.namelist() if n.endswith(".txt"))
            return z.read(name).decode("utf-8", errors="replace")
    with open(path, encoding="utf-8", errors="replace") as f:
        return f.read()

def parse(path: str, dayfirst: bool = True) -> list[Message]:
    msgs: list[Message] = []
    for line in _read_text(path).splitlines():
        m = IOS.match(line) or AND.match(line)
        if not m:
            if msgs:
                msgs[-1].text += "\n" + line
            continue
        a, b, y, h, mi, s, ampm, who, txt = m.groups()
        d, mo = (int(a), int(b)) if dayfirst else (int(b), int(a))
        y = int(y) + (2000 if len(y) == 2 else 0)
        h = int(h)
        if ampm:
            h = h % 12 + (12 if ampm.lower() == "pm" else 0)
        try:
            t = dt.datetime(y, mo, d, h, int(mi), int(s or 0))
        except ValueError:
            continue
        msgs.append(Message(t, who.strip(), txt))
    for m in msgs:
        m.kind = _classify(m.text)
    return [m for m in msgs if m.kind != "system"]
