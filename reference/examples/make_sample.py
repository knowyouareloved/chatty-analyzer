"""Generate a fictional WhatsApp export (iOS format) for demos and tests.

Maya and Leo are invented. Nothing here comes from a real conversation.
Run: python examples/make_sample.py > examples/sample_chat.txt
"""
import random, datetime as dt

random.seed(7)
A, B = "Maya Ortiz", "Leo Brandt"
start, end = dt.date(2025, 1, 10), dt.date(2026, 3, 1)

SMALL = {
    A: ["hiii", "omg", "did u eat", "class was so long", "u free later?", "look at this", "LMAO", "im so tired",
        "coming over?", "dont forget the keys", "u good?", "send pic", "wait what", "that's so funny", "ok ok",
        "on the bus", "the library is packed", "making pasta", "lol", "yesss"],
    B: ["yo", "lol", "ya", "haha", "omw", "nah", "fr", "sounds good", "cant rn", "later?", "😂", "ok", "at the gym",
        "gaming w the boys", "lmk", "true", "damn", "for sure"],
}
RARE = {  # signature phrases, used ~12% of the time so the ledger has a story
    A: ["wya", "miss u", "idiot", "babe", "baby pls", "proud of you for today", "goodnight baby", "i love you",
        "why r u ignoring me", "u hate me", "can u call"],
    B: ["bruh", "i love u", "sorry", "lol ok", "gn", "goodnight", "its not that deep", "my bad", "bet"],
}
SCENES = {
    dt.date(2025, 1, 10): [(A, "u left ur jacket at the party lol"), (B, "LMAO no way"), (B, "keep it, now u have to see me again"), (A, "smooth"), (A, "fine. coffee thursday?"), (B, "bet")],
    dt.date(2025, 2, 14): [(A, "i know its early but i love you"), (B, "wait"), (B, "i love you too actually"), (A, "ACTUALLY ?? 😭")],
    dt.date(2025, 4, 3): [(A, "can we talk about last night"), (A, "you laughed when i told you i felt left out with your friends and it really hurt me. i'm not asking you to fix everything, i just want you to take me seriously when i say something matters to me"), (B, "lol its not that deep"), (A, "it is to me"), (B, "ok sorry"), (B, "my bad fr")],
    dt.date(2025, 6, 20): [(B, "landed in berlin"), (A, "already miss u"), (A, "3 months is so long"), (B, "we'll call every day")],
    dt.date(2025, 7, 15): [(A, "you said we'd call every day"), (B, "sorry been busy w my cousins"), (A, "ok"), (A, "."), (B, "dont do the dot thing")],
    dt.date(2025, 9, 1): [(A, "WE GOT THE APARTMENT"), (B, "LETS GOOO"), (A, "4th floor, balcony, your terrible plant is coming too"), (B, "hes family")],
    dt.date(2025, 11, 22): [(B, "lost 400 on the match lol"), (A, "400?? leo thats rent money"), (B, "its fine ill win it back"), (A, "thats literally how people lose more"), (B, "relax"), (A, "can you send me the rent part before you bet anything else. im serious")],
    dt.date(2026, 1, 18): [(A, "i feel like a roommate lately"), (A, "you barely text, you barely ask about my day. i'm not trying to start a fight, i just miss when you were curious about me. i need to know if you still want this, because i do"), (B, "i do want this"), (B, "i just suck at saying stuff"), (A, "then try. thats all i want"), (B, "ok. i'll try. for real")],
    dt.date(2026, 2, 27): [(B, "made dinner. come home"), (A, "who are you"), (B, "a man trying"), (A, "i love you"), (B, "i love you too. proud of you for the interview today")],
}

def daily_volume(d):
    # warm start, long-distance spike in summer, quieter after moving in, small revival at the end
    if d < dt.date(2025, 3, 1): return random.randint(10, 40)
    if d < dt.date(2025, 6, 20): return random.randint(30, 80)
    if d < dt.date(2025, 9, 1): return random.randint(60, 140)
    if d < dt.date(2026, 2, 1): return random.randint(8, 35)
    return random.randint(15, 50)

def b_weight(d):
    # Leo's share of messages fades from ~48% to ~35%, then recovers a little
    if d < dt.date(2025, 6, 1): return 0.48
    if d < dt.date(2026, 2, 1): return 0.36
    return 0.43

def lines():
    d = start
    yield f"[{start:%d/%m/%Y}, 18:02:11] {A}: ‎Messages and calls are end-to-end encrypted. Only people in this chat can read, listen to, or share them."
    while d <= end:
        if d.month == 8 and d.day < 6 and d.year == 2025:  # a short silence after a fight
            d += dt.timedelta(days=1); continue
        t = dt.datetime.combine(d, dt.time(random.randint(9, 14), random.randint(0, 59)))
        script = SCENES.get(d, [])
        n = daily_volume(d)
        for i in range(n):
            if script and i == n // 2:
                for who, txt in script:
                    t += dt.timedelta(seconds=random.randint(20, 240))
                    yield f"[{t:%d/%m/%Y, %H:%M:%S}] {who}: {txt}"
            who = B if random.random() < b_weight(d) else A
            txt = random.choice(RARE[who] if random.random() < 0.12 else SMALL[who])
            if who == A and random.random() < 0.15:
                txt += " " + random.choice(["❤️", "🥺", "😭", "🙏"])
            if random.random() < 0.03:
                txt = "‎sticker omitted"
            t += dt.timedelta(minutes=random.choice([0, 0, 1, 2, 5, 20, 45, 90]))
            if t.date() != d:
                break
            yield f"[{t:%d/%m/%Y, %H:%M:%S}] {who}: {txt}"
        d += dt.timedelta(days=1)

if __name__ == "__main__":
    print("\n".join(lines()))
