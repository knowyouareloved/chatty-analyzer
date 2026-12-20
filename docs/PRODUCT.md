# RUMU product spec (section 1)

RUMU ("rizz up, money up") is a private texting coach that knows your actual chat.
This file is what an engineer builds from: who it is for, what it promises, what it refuses,
and the exact words on every section-1 screen in English, Spanish and Japanese.

## 1. Who it is for

People of 17 to about 25 who are texting someone they like (talking stage, situationship, new
or long relationship) on WhatsApp or LINE, and who have at some point screenshotted a chat to a
friend and asked "what do I say?" or "am I reading this right?". They are comfortable with
apps, tired of subscriptions that shout, and protective of their chats.

Not for: under-17s, group chats, work chats, anyone looking for lines to pressure someone.

## 2. The promise

> RUMU reads the chat you actually had and tells you, with numbers, what is really going on,
> without the chat leaving your device.

Section 1 delivers the first half with no AI at all: import, count, show. Later sections add
an AI narrator and a reply helper on top of the same numbers.

## 3. Three things RUMU knows that screenshot-reply apps do not

| | A screenshot app sees | RUMU knows |
| --- | --- | --- |
| **Your voice** | the last few bubbles | how you actually text over months: length, rhythm, the words you use. Later, replies sound like you, not like a pickup line. |
| **This person** | nobody in particular | this one person's habits: when they write, how fast they answer, who starts. Advice fits them, not "girls" or "guys". |
| **Evidence** | a vibe | every claim points at the log: a count, a date, a month. If RUMU cannot show it, RUMU does not say it. |

## 4. Tone of voice

1. **Numbers first, then words.** Lead with the count, follow with one plain sentence.
2. **Honest, not harsh.** Say what the log shows. Never guess a feeling or a motive from a number.
3. **Plain words.** Write like a level-headed friend. No slang we would have to retire in a
   year, no "bestie", no exclamation marks, no emoji in the interface.
4. **Short.** Headlines under 8 words. One idea per sentence.
5. **"You" and "them".** Never "your crush", "your ex", "he", "she". RUMU does not know.
6. **Calm about problems.** Errors say what happened, that nothing was lost or sent, and what to do.
7. **Serious about safety.** The safety card has no jokes, no softening, no exclamation.
8. **Per language, not translated.** Spanish uses "tú" and neutral vocabulary that works in
   Spain and Latin America. Japanese uses polite です/ます with short sentences, no slang, no
   emoji, full-width punctuation, and "トーク" for a chat.

Formatting: numbers and dates come from `Intl` in the interface language (`11,739` / `11.739`
/ `11,739`; `10 Jan 2025` / `10 ene 2025` / `2025年1月10日`). Names from the chat are shown
exactly as exported and never translated.

## 5. Lines RUMU will not cross

- **No pressure, no manipulation.** No negging, jealousy plays, guilt, fake scarcity, "make
  them chase you", love-bombing scripts or ways around a boundary. Not in copy, not in later
  AI output, not as a paid tier.
- **No means no, and silence is an answer.** RUMU never coaches anyone past a "no", a block or
  a long silence. It can say the silence is there and how long it is.
- **17+.** An age gate on first run. Nothing in the product is written for children.
- **Safety topics first and without jokes.** If the chat touches consent, sexual health,
  money or gambling, alcohol or drugs, control, or crisis, that card comes before every number
  and uses the plainest words we have.
- **The other person never consented.** So the minimum leaves the device. In section 1 that
  minimum is nothing: no upload, no analytics, no account, no fonts or scripts from other
  hosts. Later sections must say exactly what is sent, before it is sent.
- **No scores for people.** No "rizz score", no compatibility percentage, no ranking of the
  other person. Counts describe a conversation, not someone's worth.
- **No dark patterns.** No streak guilt, no countdown offers, no weekly subscription traps.
- **Delete means delete.** One action removes every chat and every number from the device.
