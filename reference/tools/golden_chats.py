"""Synthetic chats for the golden files: a seeded generator, no real people, no real messages.

Each function decorated with @chat returns the text (or bytes) of one export. make_golden.py
writes it to core/tests/golden/chats/<name>.txt and runs the frozen Python tool on it.
The random numbers come from the small generator below (not from `random`), so the files are
the same on every Python version.
"""
from __future__ import annotations
import datetime as dt

GENERATED: list[tuple[str, object, bool, str | None]] = []
EXTENSION: dict[str, str] = {}


def chat(name: str, dayfirst: bool = True, me: str | None = None, ext: str = "txt"):
    def register(fn):
        GENERATED.append((name, fn, dayfirst, me))
        EXTENSION[name] = ext
        return fn
    return register


class Rng:
    """A 64-bit linear congruential generator (Knuth's MMIX constants)."""
    MASK = (1 << 64) - 1

    def __init__(self, seed: int):
        self.state = seed & self.MASK

    def next(self) -> int:
        self.state = (self.state * 6364136223846793005 + 1442695040888963407) & self.MASK
        return self.state >> 33

    def below(self, n: int) -> int:
        return self.next() % n

    def pick(self, seq):
        return seq[self.below(len(seq))]

    def chance(self, percent: int) -> bool:
        return self.below(100) < percent


def conversation(rng: Rng, start: dt.datetime, days: int, people, lines, per_day=(0, 30), skip=10, turn=55):
    """(time, sender, text) for `days` days: each day is one or more bursts of messages."""
    out = []
    for d in range(days):
        if rng.chance(skip):
            continue
        t = start + dt.timedelta(days=d, hours=rng.below(5), minutes=rng.below(60), seconds=rng.below(60))
        who = rng.below(2)
        for _ in range(per_day[0] + rng.below(per_day[1] - per_day[0] + 1)):
            t += dt.timedelta(seconds=1 + rng.below(rng.pick((20, 40, 60, 90, 150, 300, 600, 1800, 7200, 20000))))
            if rng.chance(turn):
                who = 1 - who
            out.append((t, people[who], rng.pick(lines)))
    return out


def stamp(t: dt.datetime, style: str) -> str:
    h12 = t.hour % 12 or 12
    ap = "AM" if t.hour < 12 else "PM"
    if style == "ios":            # [09/11/2024, 20:52:13] Name: text
        return f"[{t:%d/%m/%Y, %H:%M:%S}] "
    if style == "ios-us":         # [11/9/24, 8:52:13 PM] Name: text
        return f"[{t.month}/{t.day}/{t:%y}, {h12}:{t:%M:%S} {ap}] "
    if style == "android":        # 09/11/2024, 20:52 - Name: text
        return f"{t:%d/%m/%Y, %H:%M} - "
    if style == "android-ampm":   # 9/11/24, 8:52 PM - Name: text
        return f"{t.day}/{t.month}/{t:%y}, {h12}:{t:%M} {ap} - "
    raise ValueError(style)


def render(msgs, style: str) -> str:
    return "".join(f"{stamp(t, style)}{who}: {text}\n" for t, who, text in msgs)


EN = ["hey", "hi", "u up?", "lol", "ok", "sounds good", "making pasta", "im so tired", "what are you doing later",
      "good morning", "goodnight", "gn", "miss you", "miss u already", "i love you", "ily", "sorry", "sry my phone died",
      "its not that deep", "bruh", "haha", "hahaa ok", "wya", "where are you", "are you mad", "r u mad", "proud of you",
      "can we talk tonight", "call me when you can", "did you eat", "the train is late again", "that movie was so good",
      "i think you hate me", "u hate me", "no i dont", "baby", "babe come over", "thinking about the weekend",
      "work was awful today", "i'm done with this week", "tell me about your day", "what do you want for dinner",
      "yeah", "maybe", "idk", "fine", "whatever you want", "ok but seriously", "LOL", "wait what", "omg", "same"]


@chat("android-24h")
def android_24h() -> str:
    """Android export, 24-hour clock, four-digit years: 09/11/2024, 20:52 - Name: text."""
    rng = Rng(101)
    msgs = conversation(rng, dt.datetime(2024, 9, 1, 7), 120, ("Noor Haddad", "Sam Okafor"), EN)
    return render(msgs, "android")


@chat("android-ampm", me="Priya Raman")
def android_ampm() -> str:
    """Android export with a 12-hour clock and two-digit years. Some lines use the narrow
    no-break space (U+202F) before AM/PM that newer phones write, some use lower case."""
    rng = Rng(202)
    msgs = conversation(rng, dt.datetime(2024, 11, 20, 0), 90, ("Priya Raman", "Tom Becker"), EN, per_day=(2, 40), skip=5)
    out = []
    for t, who, text in msgs:
        line = f"{stamp(t, 'android-ampm')}{who}: {text}\n"
        style = rng.below(4)
        if style == 1:
            line = line.replace(" AM - ", "\u202fAM - ").replace(" PM - ", "\u202fPM - ")
        elif style == 2:
            line = line.replace(" AM - ", " am - ").replace(" PM - ", " pm - ")
        out.append(line)
    return "".join(out)


@chat("ios-month-first", dayfirst=False, me="Dana Whitfield")
def ios_month_first() -> str:
    """iPhone set to US English: [12/31/24, 8:52:13 PM], month first."""
    rng = Rng(303)
    msgs = conversation(rng, dt.datetime(2024, 12, 5, 6), 75, ("Dana Whitfield", "Marcus Lee"), EN, per_day=(1, 25))
    return render(msgs, "ios-us")


ES = ["hola", "buenos días", "buenas noches mi amor", "descansa", "te quiero", "te quiero mucho", "te amo", "te amooo",
      "te adoro", "te extraño", "te echo de menos", "perdón", "perdon no vi tu mensaje", "lo siento", "disculpa la tardanza",
      "jajaja", "jajajaja qué risa", "ja", "no es para tanto", "no es pa tanto", "¿dónde estás?", "donde andas",
      "¿estás enojada?", "te enojaste?", "me odias", "guapa", "qué guapo", "amor", "amorcito ven", "bebé", "bebe ya llegué",
      "estoy orgullosa de ti", "orgulloso de ti", "¿qué haces mañana?", "ya comí", "voy saliendo del trabajo", "ok", "sí",
      "siii", "nooo", "pues no sé", "como quieras", "bueno", "mañana te cuento", "qué día tan largo", "el niño está dormido",
      "QUÉ", "Ándale pues", "ÉL no vino", "ñoño", "también", "tambien", "porque sí", "quizás más tarde", "está lloviendo"]


@chat("spanish", me="Lucía Fernández")
def spanish() -> str:
    """A chat in Spanish: accents, ñ, inverted question marks, upper-case accented letters."""
    rng = Rng(404)
    msgs = conversation(rng, dt.datetime(2025, 1, 3, 7), 100, ("Lucía Fernández", "Andrés Muñoz"), ES, per_day=(0, 35))
    return render(msgs, "ios")


EMO = ["😂", "😂😂😂", "🥺", "❤️", "❤", "💀", "😭😭", "🔥", "✨", "👍", "👍🏽", "🙏🏿", "🫶", "🫠", "🥹", "😍😍", "☀️", "☕", "✔️", "⭐",
       "👩‍👩‍👧", "🏳️‍🌈", "🇪🇸", "1️⃣", "🤷‍♀️", "💅", "🎉🎉", "😤", "🫡", "➿", "♥️", "🀄", "™", "😀😃😄😁😆😅😂🤣"]


@chat("emoji-heavy")
def emoji_heavy() -> str:
    """Mostly emoji: skin tones, joined families, flags, keycaps, variation selectors, and a
    few symbols just outside the ranges the reference counts."""
    rng = Rng(505)
    lines = []
    for _ in range(160):
        parts = [rng.pick(EMO) for _ in range(1 + rng.below(4))]
        if rng.chance(50):
            parts.insert(rng.below(len(parts) + 1), rng.pick(EN))
        lines.append(" ".join(parts) if rng.chance(70) else "".join(parts))
    msgs = conversation(rng, dt.datetime(2025, 2, 1, 8), 60, ("Jo 🌸", "Kai"), lines, per_day=(3, 30), skip=5)
    return render(msgs, "ios")


@chat("multi-line")
def multi_line() -> str:
    """Messages that run over several lines: blank lines, indented lines, lists, a pasted
    line that looks almost like a timestamp, and long messages past the 280-character cut."""
    rng = Rng(606)
    pieces = EN + ["- milk\n- eggs\n- bread", "ok so\n\nhere is the thing", "first\n  second (indented)\n\tthird (tab)",
                   "you wrote:\n> [09/11/2024 20:52] not a real header\nand i never answered",
                   "list:\n1. sorry\n2. i love you\n3. goodnight", "line one\nline two\nline three\nline four\nline five"]
    lines = []
    for _ in range(140):
        if rng.chance(15):
            lines.append(" ".join(rng.pick(EN) for _ in range(30 + rng.below(60))))
        elif rng.chance(40):
            lines.append("\n".join(rng.pick(pieces) for _ in range(2 + rng.below(4))))
        else:
            lines.append(rng.pick(pieces))
    msgs = conversation(rng, dt.datetime(2025, 3, 10, 9), 70, ("Imani Clarke", "Ravi Shah"), lines, per_day=(0, 20))
    return render(msgs, "android")


CALLS = ["\u200eVoice call, \u200e12 min", "\u200eVoice call, \u200e1 hr 5 min", "\u200eVideo call, \u200e45 min", "\u200eVideo call, \u200e2 hr",
         "\u200eMissed voice call", "\u200eMissed video call", "\u200eVoice call, \u200e34 sec", "\u200eVoice call, \u200eNo answer",
         "Voice call, 3 min", "Video call, 1 hr", "Missed group call", "\u200eVideo call, \u200e1 hr 59 min", "Voice call, 120 min"]


@chat("calls", me="Elena Petrova")
def calls() -> str:
    """Voice and video calls with durations in minutes and hours, missed calls, and text
    messages that only talk about calls."""
    rng = Rng(707)
    lines = EN + CALLS * 3 + ["that voice call was 20 min of you eating", "3 hr 10 min on the phone lol", "call me in 5 min"]
    msgs = conversation(rng, dt.datetime(2025, 4, 2, 6), 80, ("Elena Petrova", "Hugo Martin"), lines, per_day=(0, 18))
    return render(msgs, "ios")


MEDIA = ["<Media omitted>", "\u200eimage omitted", "\u200esticker omitted", "\u200eGIF omitted", "\u200evideo omitted", "\u200eaudio omitted",
         "\u200edocument omitted", "\u200e<attached: 00000042-PHOTO-2025-05-01-10-00-00.jpg>", "look\n<attached: 00000043-VIDEO.mp4>",
         "This message was deleted", "You deleted this message", "\u200eThis message was deleted.", "\u200eContact card omitted",
         "i omitted the boring part", "who deleted this message? oh. this message was deleted", "IMAGE OMITTED"]


@chat("media-deleted")
def media_deleted() -> str:
    """Photos, stickers, attachments and deleted messages from both phones, and a few text
    messages that happen to contain the same words."""
    rng = Rng(808)
    msgs = conversation(rng, dt.datetime(2025, 5, 1, 8), 65, ("Yuki Tanaka", "Ben Adler"), EN + MEDIA * 4, per_day=(0, 26))
    return render(msgs, "android-ampm")


@chat("long-silences")
def long_silences() -> str:
    """Stretches of daily talk separated by silences of days, weeks and months, across a
    leap day and a new year. Two silences are equally long, so the tie rule is exercised."""
    rng = Rng(909)
    people = ("Farah Aziz", "Owen Price")
    msgs = []
    start = dt.datetime(2023, 12, 20, 9)
    for active, silent in ((14, 21), (3, 21), (30, 2), (1, 60), (45, 9), (2, 0)):
        msgs += conversation(rng, start, active, people, EN, per_day=(1, 15), skip=0)
        start += dt.timedelta(days=active + silent)
    return render(msgs, "ios")


@chat("tiny")
def tiny() -> str:
    """Three messages on one day: no silence, no pivots, medians from a single reply."""
    return ("[14/02/2025, 21:00:00] Ali: happy valentines ❤️\n"
            "[14/02/2025, 21:00:45] Bea: i love you\n"
            "[14/02/2025, 21:07:15] Ali: ily\n")


FLAGGED = ["i was so drunk i dont remember", "you said no and i should have listened", "i didn't want to", "i didnt want to go",
           "it wasn't ok", "you pressured me", "do we need plan b", "im scared im pregnant", "pregnancy test tomorrow",
           "did you take the pill", "we need condoms", "lost 400 on the match", "send me 200 pls", "bet 50 on it", "back at the casino",
           "stop gambling", "i had a blackout", "way too high last night", "where were you", "who were you with", "block her",
           "delete him", "let me check your phone", "sometimes i want to die", "i might hurt myself", "estaba muy borracha",
           "te dije que no", "no quería", "creo que estoy embarazada", "préstame 500", "me debes 2000", "andaba bien pedo",
           "no me acuerdo de nada", "¿con quién estabas?", "enséñame tu teléfono", "eres muy celoso", "bórralo ya",
           "me quiero morir", "ya no quiero vivir",
           # near misses that must NOT be flagged
           "a standard day", "lost my keys", "casinos are boring", "understood", "el torpedo", "pedorro", "celosía"]


@chat("safety-flags", me="Mara Voss")
def safety_flags() -> str:
    """Seven months with every safety flag raised in English and Spanish, close together and
    far apart (the excerpt windows overlap), plus near misses. Volume changes from month to
    month, so the pivot section of the excerpts is exercised too."""
    rng = Rng(1010)
    people = ("Mara Voss", "Eli Novak")
    msgs = []
    start = dt.datetime(2025, 1, 1, 8)
    for month, (per_day, percent) in enumerate(((12, 2), (30, 6), (8, 1), (25, 12), (4, 0), (20, 4), (26, 8))):
        lines = EN * 3 + ES + FLAGGED * percent
        msgs += conversation(rng, start + dt.timedelta(days=30 * month), 30, people, lines, per_day=(per_day // 2, per_day), skip=8,
                             turn=35 + 5 * month)
    return render(msgs, "ios")


@chat("rounding-ties")
def rounding_ties() -> str:
    """Built by hand so that numbers land exactly halfway between two roundings, where
    Python goes to the even digit and JavaScript's toFixed goes up:
      * B always replies after 15 s (median 0.25 min -> 0.2), A after 45 s (0.75 -> 0.8);
      * in January A's messages average 2.25 characters (-> 2.2) and B's 2.75 (-> 2.8);
      * 11 of 176 text messages are late at night: 0.0625 -> 0.062;
      * February has 12.5 % more messages than January (-> 0.12, "+12%") and B's share of
        conversation starts moves from 1/8 to 1/2 (0.375 -> 0.38, "+38%")."""
    out = []
    counts = {}

    def burst(day: dt.date, hour: int, minute: int, size: int, starter: str, month_key: str):
        t = dt.datetime(day.year, day.month, day.day, hour, minute)
        who = starter
        for i in range(size):
            if i:
                who = "B" if who == "A" else "A"
                t += dt.timedelta(seconds=15 if who == "B" else 45)
            n = counts.get((month_key, who), 0)
            counts[(month_key, who)] = n + 1
            length = ((2, 2, 2, 3) if who == "A" else (3, 3, 3, 2))[n % 4]
            out.append((t, "Ada" if who == "A" else "Bo", "ok!"[:length] if length == 3 else "ok"))

    # January: 16 bursts on 10 days (8 of 4 messages, 8 of 6): 80 messages, B starts 2 of 16.
    jan = [dt.date(2025, 1, d) for d in range(6, 16)]
    slots = [(d, h) for d in jan[:6] for h in (9, 15)] + [(d, 9) for d in jan[6:]]
    for i, (d, h) in enumerate(slots):
        late = i == 5
        burst(d, 22 if late else h, 30 if late else 0, 4 if i % 2 == 1 else 6, "B" if i in (3, 12) else "A", "jan")
    # February: 16 bursts on 10 days (13 of 6, 3 of 4): 90 messages, B starts 8 of 16.
    feb = [dt.date(2025, 2, d) for d in range(3, 13)]
    slots = [(d, h) for d in feb[:6] for h in (9, 15)] + [(d, 9) for d in feb[6:]]
    for i, (d, h) in enumerate(slots):
        late = i == 7
        burst(d, 22 if late else h, 30 if late else 0, 4 if i in (0, 5, 10) else 6, "B" if i % 2 else "A", "feb")
    # March: one day, 5 messages at noon and 1 late at night.
    burst(dt.date(2025, 3, 2), 12, 0, 5, "A", "mar")
    burst(dt.date(2025, 3, 2), 23, 30, 1, "B", "mar")
    return render(out, "ios")


ODD = ["𝓱𝓮𝓵𝓵𝓸", "𝒊 𝒍𝒐𝒗𝒆 𝒚𝒐𝒖", "𝕤𝕠𝕣𝕣𝕪 sorry", "cafe\u0301 man\u0303ana", "te quiero\u0301", "perdo\u0301n", "perdón", "bebe\u0301", "jajaja\u0301",
       "ΟΔΥΣΣΕΥΣ ΣΟΦΟΣ", "İSTANBUL İLY", "STRASSE ẞ ß", "ǅ ǈ ǋ", "OK \u212a", "ＳＯＲＲＹ", "日本語のメッセージ 大好き", "مرحبا كيف حالك",
       "שלום", "नमस्ते", "a\u0300\u0301\u0302\u0303 stacked", "👨‍👩‍👧‍👦 family 𝓯𝓪𝓶", "𓀀𓀁𓀂", "\U0001F1EF\U0001F1F5", "x\u200by zero\u200dwidth",
       "\u202eright to left override", "tab\there", "nbsp\u00a0here", "\ufffd replacement", "𝟙𝟚𝟛 min", "٤٥ min", "ⅻ Ⅷ ½", "ﬁnally ﬂat",
       "I LOVE YOU", "SORRY", "Te Amo", "GOODNIGHT 😴", "MIẞ YOU", "LOL lol LoL"]


@chat("non-bmp-combining", me="Zoë 𝒵")
def non_bmp_combining() -> str:
    """Characters outside the Basic Multilingual Plane (one character, two UTF-16 units),
    combining accents (two characters that look like one), case mappings that change length,
    other scripts and invisible marks. Long messages mix them so the 280-character cut and
    the length ordering both depend on counting code points. Two pairs of equally long
    messages at the same second differ only by an emoji against a U+FF01/U+FFFD character:
    they sort differently by code point (Python) and by UTF-16 unit (JavaScript)."""
    rng = Rng(1111)
    people = ("Zoë 𝒵", "Re\u0301mi")
    lines = list(ODD)
    for _ in range(40):
        lines.append(" ".join(rng.pick(ODD) for _ in range(20 + rng.below(40))))
    lines.append("😀" * 400)
    lines.append("é😀" * 200)
    msgs = conversation(rng, dt.datetime(2025, 6, 1, 8), 50, people, lines, per_day=(2, 24), skip=4)
    out = render(msgs, "ios")
    tied = dt.datetime(2025, 7, 25, 12, 0, 0)
    for first in ("😀", "\uff01", "\ufffd", "😁", "\ue000"):
        out += f"{stamp(tied, 'ios')}{people[0]}: {first}{'x' * 1999}\n"
        out += f"{stamp(tied, 'ios')}{people[1]}: {'y' * 1000}{first}{'z' * 999}\n"
    return out


@chat("edge-cases", me="Nobody By This Name")
def edge_cases() -> bytes:
    """Everything awkward in one file, written as bytes: Windows and old-Mac line endings,
    the rarer line separators inside a message, text before the first message, impossible
    dates, iOS and Android lines mixed, timestamps in Arabic-Indic digits, a left-to-right
    mark before the bracket, broken UTF-8 bytes, messages out of time order, two more people
    who say little, a system notice, an empty message, and a "me" that matches nobody."""
    rng = Rng(1212)
    people = ("Wren", "Sol")
    base = conversation(rng, dt.datetime(2025, 8, 1, 7), 40, people, EN, per_day=(1, 12))
    out: list[bytes] = [b"WhatsApp Chat with Sol\r\n", b"\r\n"]
    for i, (t, who, text) in enumerate(base):
        style = ("ios", "android", "ios-us-dayfirst", "android-ampm")[i % 4]
        head = f"[{t.day}/{t.month}/{t:%y}, {t.hour % 12 or 12}:{t:%M:%S} {'AM' if t.hour < 12 else 'PM'}] " if style == "ios-us-dayfirst" else stamp(t, style)
        if i % 9 == 0:
            head = "\u200e" + head
        if i % 37 == 5:
            head = head.translate(str.maketrans("0123456789", "٠١٢٣٤٥٦٧٨٩"))
        ending = (b"\r\n", b"\n", b"\r")[i % 3]
        out.append(f"{head}{who}: {text}".encode("utf-8") + ending)
        if i % 23 == 0:
            out.append("continued\u2028after a line separator\x0band a vertical tab\x1cand a file separator\x85and a next-line\n".encode("utf-8"))
        if i % 31 == 7:
            out.append(b"[31/02/2025, 10:00:00] Wren: this date does not exist\nits second line joins the message above\n")
            out.append(b"13/13/2025, 10:00 - Sol: neither does this one\n")
            out.append(b"[01/01/2025, 25:61:00] Sol: nor this time\n")
        if i % 41 == 3:
            out.append(b"[05/08/2025, 09:00:00] Wren: broken bytes \xff\xfe then \xf0\x9f\x98 a cut emoji, \xc0\x80 an overlong NUL, \xed\xa0\x80 a surrogate\n")
        if i % 29 == 11:
            out.append("[06/08/2025, 23:59:59] Third Person: hello both\n05/08/2025, 08:00 - Fourth: hi: with: colons\n".encode("utf-8"))
        if i % 43 == 2:
            out.append("07/08/2025, 12:00 - Sol changed the group description\n[07/08/2025, 12:00:01] Sol: \n[07/08/2025, 12:00:02]  Wren \u00a0: spaces around my name\n".encode("utf-8"))
        if i == 100:
            out.append("[01/08/2025, 00:00:01] Sol: \u200eMessages and calls are end-to-end encrypted. Tap to learn more.\n".encode("utf-8"))
            out.append("[31/12/1999, 23:59:59] Wren: a message from last century, out of order\n".encode("utf-8"))
    return b"".join(out)


@chat("zipped", ext="zip")
def zipped() -> bytes:
    """A WhatsApp .zip export: a photo, the chat, and a second .txt that must be ignored
    because the first .txt in the zip's own order wins. Entries are stored without compression
    and carry a fixed date, so the file is byte-identical whichever zlib Python was built with
    (reading compressed entries is covered by core/tests/read.test.ts)."""
    import io, zipfile
    rng = Rng(1313)
    text = render(conversation(rng, dt.datetime(2025, 9, 1, 7), 30, ("Gia Romano", "Pat Quinn"), EN + ES), "ios")
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        for name, data, method in (("00000001-PHOTO-2025-09-01.jpg", b"\xff\xd8\xff\xe0 not really a photo", zipfile.ZIP_STORED),
                                   ("_chat.txt", text.encode("utf-8"), zipfile.ZIP_STORED),
                                   ("notes.txt", b"[01/01/2025, 10:00:00] Wrong: file\n", zipfile.ZIP_STORED)):
            info = zipfile.ZipInfo(name, date_time=(2025, 9, 30, 12, 0, 0))
            info.compress_type = method
            z.writestr(info, data)
    return buf.getvalue()
