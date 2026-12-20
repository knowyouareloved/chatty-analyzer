# How Chatty Analyzer picks what to read

Long chats are the hard part. A two-year relationship can easily run past 100,000 messages, around 2 million tokens, which is far too much for one pass. Random sampling misses the moments that matter, so `excerpts.py` uses three signals instead.

**1. Safety flags first.** Regex families in `stats.SAFETY_FLAGS` (consent, sexual health, gambling and money, substances, control, crisis) find candidate moments. Each hit gets a ±6-message window, and nearby hits are merged so the writer sees a conversation rather than isolated lines. These always go into the prompt, and the narrator prompt requires them to be dealt with before any jokes.

**2. Pivot months.** For each pair of consecutive full months we score
`|volume change| + 2 × |change in the reader's share of conversation starts|`.
Initiation share is weighted double because it moves before volume does: people stop reaching out before they stop replying. The top months contribute their longest messages, which is where people tend to explain themselves.

**3. Recency.** The last 300 messages anchor the "where you are now" section, because the most recent dynamic is what the reader actually wants to understand.

## Metric definitions

| Metric | Definition |
|---|---|
| Conversation start | First text after ≥ 4 hours with no messages from anyone |
| Message length | Characters per text message (media, calls, deleted excluded) |
| Affection | Text matching `i love you / ily / te amo / te quiero / je t'aime` |
| Late-night share | Texts sent 22:00–01:59 local time |
| Longest silence | Longest run of calendar days with no messages |

All counts come from pattern matching, so they're close, not exact. The report footer says so.
