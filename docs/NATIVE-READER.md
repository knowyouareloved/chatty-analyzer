# For a native reader: what to check in Spanish and Japanese

The Spanish and Japanese in RUMU were written with care and not by a native reader checking each other's
work: **nobody whose first language it is has read them yet.** This is the short list to give that person. Everything else is in
[PRODUCT.md](PRODUCT.md); the pages in `store/pages/` and the texts in `store/listing/` need a full read.

How to use it: read the sentence aloud. If a friend would not say it like that, change it in PRODUCT.md, run
`node design/tools/check-copy.mjs` and `npm run copy -w app`.

## Read these first: they matter when somebody is not well

| Keys | Why |
| --- | --- |
| `safety.crisis`, `safety.emergency`, `reply.stop.crisis.*` | Must be plain, warm and free of any reproach, in a moment when nothing else matters |
| `reply.stop.danger.*` | Tells a person who may be watched how to get help. Also speaks to the one doing the harm |
| `reply.stop.minor.*` | "It is not your fault" / "No es culpa tuya" / 「あなたは悪くありません」 |
| `reply.stop.not_sober.do2` | An instruction to call an ambulance |

A person who works on a helpline in Spain or Japan would be the best reader for this table. The app names no phone number, because numbers
differ by country and an outdated one is worse than none; whether to add checked numbers per country is a decision for the owner.

## Español (España)

| Key | Text | Question |
| --- | --- | --- |
| `reply.title` | ¿Qué te han escrito? | Plural for one person, to avoid saying he or she. Natural? |
| `reply.vibe.warm` | Con cariño | Too intimate for a first week of talking? |
| `reply.vibe.direct` | Sin rodeos | |
| `reply.options.up` / `down` | Suena a mí / No suena a mí | Said of a text? |
| `reply.quiet.open` | Aún no responde | |
| `reply.stop.said_no.body` | …maneras de saltarse un no | |
| `reply.stop.fading.title` | Se va aplazando una y otra vez | |
| `reply.stop.silence.title` | El siguiente le toca a la otra persona | "la otra persona" is used everywhere instead of él/ella. Tiring? |
| `reply.send.off` | Se queda aquí | |
| `reply.wait.note` | Ninguna respuesta se ha estropeado por cinco minutos | A small joke. Does it land? |
| `start.sample` | Echar un vistazo primero | |
| `warmth.title` | El cariño, mes a mes | |
| `phrase.mad` | te enojaste | It is the word the counter looks for (Latin America); Spain says "te enfadaste" |
| guides (`guide.*`) | menu names | Compare with the Spanish menus on a phone |

## 日本語

| Key | Text | Question |
| --- | --- | --- |
| `nav.overview` | まとめ | |
| `reply.lead` | 選ぶのも、直すのも、送るのもあなたです。 | Too much like an advertisement? |
| `reply.vibe.playful` | 軽い感じで | Could 軽い be read as "not serious about someone"? |
| `reply.vibe.plain.meta` | かざらず、ふつうに | |
| `reply.options.up` / `down` | 自分らしい / 自分らしくない | |
| `reply.stop.said_no.title` | 相手は断っています。 | Clear without being cold? |
| `reply.stop.uncomfortable.title` | 相手は、いやな思いをしたと伝えています。 | |
| `reply.stop.needs_space.body` | 距離を置くとは、やさしいメッセージも含めて、送らないことです。 | |
| `reply.stop.silence.title` | 最後に送ったのはあなたです。次は相手の番です。 | Sounds like a reproach? It must not |
| `reply.stop.fading.body` | {n}回見送りになり… | |
| `reply.wait.note` | 5分遅れてだめになる返信は、まずありません。 | A small joke |
| `reply.quote` | 「{text}」 | |
| Throughout | あなた / 相手 | あなた can feel stiff or distant. It is used where a subject is needed; where can it go? |
| Throughout | 下書き for "draft" | |
| guides (`guide.*`) | menu names | Compare with the Japanese menus on a phone |
| App Store name | RUMU トークと返信の相談相手 | |

The model's own Spanish and Japanese (reports, drafts, reasons) cannot be judged before a real model has written
some. `eval/` has a blind rating sheet for that.
