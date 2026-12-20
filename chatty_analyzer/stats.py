"""Behavioral metrics for a two-person chat: volume, effort, initiation, affection, rhythm."""
from __future__ import annotations
import re, statistics as st
from collections import Counter, defaultdict
from .parse import Message

INIT_GAP_H = 4  # a message after this many silent hours "starts" a conversation

AFFECTION = r"\bi love (you|u)\b|\bily\b|\bilysm\b|\bte quier[oe]+\b|\bte amo+\b|\bte adoro+\b|\bje t'aime\b"
APOLOGY = r"\bsorry\b|\bsry\b|\bsowwy\b|perd[oó]n|lo siento|disculpa"
EMOJI = re.compile("[\U0001F300-\U0001FAFF☀-➿❤]")
STOP = set("""i you the a to and it is that im u in of me my so for not but no its like just on be was what do have this ur
with are dont at if yeah ok can all we know he she get go will i'm one too up about or how they when want why did out then
there more as also now ill gonna your am yes okay think well lol oh even an from been really would had wait has bc him her
them because see time ive cuz were que de la el en y es lo un una por con para pero yo tu te me se mi si no ya ahi del los al
pues pero muy mas como esta este eso esa todo nada algo tambien porq porque esq osea asi bueno siii sii siiii nooo""".split())

# Phrases worth counting per person. Each entry: label -> regex. Extend freely.
LEXICON = {
    "baby / babe": r"\bbab(y|e)\b|\bbby\b|\bbeb[eé]\b",
    "mi amor / amor": r"\bamor(cito)?\b",
    "guapa / guapo": r"\bguap[oa]\b",
    "proud of you": r"proud of (you|u)\b|orgullos[oa] de ti",
    "miss you": r"miss (you|u)\b|te extra[nñ]o|te echo de menos",
    "goodnight": r"good ?night|\bgn\b|buenas noches|\bdescansa\b",
    "sorry": APOLOGY,
    "not that deep": r"not (that|tht|so) deep|no es para tanto|no es pa tanto",
    "u hate me": r"(u|you) hate me|me odias",
    "wya": r"\bwya\b|where (r|are) (u|you)\b|d[oó]nde (est[aá]s|andas)",
    "are you mad": r"(r|are) (u|you) mad|est[aá]s enojad[oa]|te enojaste",
    "bruh": r"\bbruh\b",
    "haha / lol": r"\b(haha+|lol|lmao)\b",
    "jaja": r"\bja[ja]{2,}\b",
}

# Topics a report must look at carefully. Excerpts around these get surfaced for the writer.
SAFETY_FLAGS = {
    "consent": r"\b(so drunk|out of it|didn'?t want to|said no|wasn'?t ok|without asking|pressured|muy borrach[ao]|no quer[ií]a|te dije que no|sin preguntar|me presionaste)\b",
    "sexual_health": r"\b(pregnan\w*|plan b|morning after|abortion|the pill|condoms?|std|sti|embaraz\w*|pastilla del d[ií]a siguiente|anticonceptiv\w*|cond[oó]n|cond[oó]nes|aborto|prueba de embarazo)\b",
    "gambling_money": r"\b(casino|gambl\w*|betting|bet \d+|roulette|blackjack|lost \d+k?|send me \d+k?|apuest\w*|apost\w*|pr[eé]stame|me debes|te debo)\b",
    "substances": r"\b(blackout|too high|overdose|od'?d|so drunk|muy borrach[ao]|pedo(te)?|cruda horrible|no me acuerdo de nada)\b",
    "control": r"\b(where were you|who were you with|delete (him|her)|block (him|her)|check(ing)? (your|ur) phone|con qui[eé]n est(abas|[aá]s)|b[oó]rral[oa]|bloqu[eé]al[oa]|tu ubicaci[oó]n|ens[eé][nñ]ame (tu|el) (cel|tel[eé]fono)|celos[oa]?|me revisas)\b",
    "crisis": r"\b(kill myself|want to die|end it all|self ?harm|hurt myself|me quiero morir|quiero morirme|suicid\w*|hacerme da[nñ]o|ya no quiero vivir)\b",
}

def _who_keys(msgs):
    c = Counter(m.sender for m in msgs)
    people = [p for p, _ in c.most_common(2)]
    if len(people) < 2:
        raise ValueError("Chatty Analyzer needs a chat with two people.")
    return people

def compute(msgs: list[Message], me: str | None = None) -> dict:
    a, b = _who_keys(msgs)
    if me and me in (a, b):  # put "me" second so charts read "them vs you"
        a, b = (b, a) if me == a else (a, b)
    key = {a: "A", b: "B"}
    msgs = [m for m in msgs if m.sender in key]

    month = lambda t: t.strftime("%Y-%m")
    cnt, chars, init, aff, sorry = (defaultdict(Counter) for _ in range(5))
    hours = {"A": Counter(), "B": Counter()}
    daily = Counter()
    kinds = {"A": Counter(), "B": Counter()}
    lex = {k: Counter() for k in LEXICON}
    words = {"A": Counter(), "B": Counter()}
    emoji = {"A": Counter(), "B": Counter()}
    reply = {"A": [], "B": []}
    longest = {"A": [], "B": []}
    call_min = Counter()
    prev = None
    for m in msgs:
        k = key[m.sender]; mo = month(m.time); lx = m.text.lower()
        daily[m.time.date().isoformat()] += 1
        kinds[k][m.kind] += 1
        if prev is None or (m.time - prev.time).total_seconds() > INIT_GAP_H * 3600:
            init[mo][k] += 1
        if prev is not None and key[prev.sender] != k:
            gap = (m.time - prev.time).total_seconds() / 60
            if gap < 24 * 60:
                reply[k].append(gap)
        prev = m
        if m.kind == "call":
            mm = re.search(r"(\d+) min", lx); hh = re.search(r"(\d+) hr", lx)
            call_min[k] += (int(mm.group(1)) if mm else 0) + 60 * (int(hh.group(1)) if hh else 0)
        if m.kind != "text":
            continue
        cnt[mo][k] += 1
        hours[k][m.time.hour] += 1
        chars[mo][k] += len(m.text)
        if re.search(AFFECTION, lx): aff[mo][k] += 1
        if re.search(APOLOGY, lx): sorry[mo][k] += 1
        for label, rg in LEXICON.items():
            if re.search(rg, lx): lex[label][k] += 1
        for tok in re.findall(r"[a-záéíóúñ']+", lx):
            if len(tok) > 2 and tok not in STOP: words[k][tok] += 1
        for e in EMOJI.findall(m.text): emoji[k][e] += 1
        longest[k].append((len(m.text), m.time.isoformat(), m.text[:280]))

    months = sorted(set(cnt) | set(init))
    days = sorted(daily)
    import datetime as dt
    dd = [dt.date.fromisoformat(d) for d in days]
    gaps = sorted(((y - x).days - 1, x.isoformat(), y.isoformat()) for x, y in zip(dd, dd[1:]))
    streak = best = 1
    for x, y in zip(dd, dd[1:]):
        streak = streak + 1 if (y - x).days == 1 else 1
        best = max(best, streak)
    tot = Counter(); [tot.update(cnt[m]) for m in months]
    itot = Counter(); [itot.update(init[m]) for m in months]
    record = max(daily.items(), key=lambda kv: kv[1])
    late = sum(hours[k][h] for k in "AB" for h in (22, 23, 0, 1))

    return {
        "people": {"A": a, "B": b},
        "range": [msgs[0].time.isoformat(), msgs[-1].time.isoformat()],
        "totals": {"messages": len(msgs), "text": dict(tot), "initiations": dict(itot),
                   "days_active": len(days), "record_day": list(record),
                   "longest_silence_days": gaps[-1][0] if gaps else 0,
                   "longest_silence": gaps[-1][1:] if gaps else None,
                   "longest_streak_days": best,
                   "late_night_share": round(late / max(sum(tot.values()), 1), 3)},
        "months": months,
        "monthly": {m: {"count": dict(cnt[m]), "init": dict(init[m]),
                        "avg_len": {k: round(chars[m][k] / cnt[m][k], 1) for k in "AB" if cnt[m][k]},
                        "affection": dict(aff[m]), "sorry": dict(sorry[m])} for m in months},
        "hours": {k: [hours[k][h] for h in range(24)] for k in "AB"},
        "daily": dict(daily),
        "kinds": {k: dict(v) for k, v in kinds.items()},
        "call_minutes": dict(call_min),
        "reply_median_min": {k: round(st.median(v), 1) if v else None for k, v in reply.items()},
        "lexicon": {lab: dict(c) for lab, c in lex.items()},
        "top_words": {k: words[k].most_common(25) for k in "AB"},
        "top_emoji": {k: emoji[k].most_common(8) for k in "AB"},
        "longest_messages": {k: sorted(v, reverse=True)[:5] for k, v in longest.items()},
    }
