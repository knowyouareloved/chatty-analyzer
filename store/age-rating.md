# Age rating: the answers, and what proves them

Apple's questionnaire changes. The questions below are from memory of its topics: **verify** each in App Store
Connect (App information, Age Rating) and answer the wording you find there.

**RUMU is for people aged 18 and over.** The owner decided this in December 2026: one line for the age box, the stop
coach and the store. Before that the box asked for a lower age than the coach did.

**Verify first:** as far as this document's author recalls, Apple changed its ratings in 2025 to 4+, 9+, 13+, 16+ and 18+. Choose 18+.

| Topic | Answer | Why, and where it is proven |
| --- | --- | --- |
| Unrestricted web access | No | The app opens no web pages. Its content security policy allows only itself and one server: `app/build/static-files.ts` |
| Messaging or chat between users | No | It opens exported files. Nothing is sent to other users; there are no users to send to |
| User-generated content shown to others | No | Nothing a person adds is visible to anyone else |
| Advertising | No | No advertising code; `package.json` files list every dependency |
| Gambling, contests, loot boxes | No | None. The word "gambling" appears only on the safety card |
| Violence, horror | None | The app's own content has none. A person's own chat may; the safety card then shows topics and counts, never the words |
| Profanity or crude humour | Infrequent or mild | The app writes none, but it shows a person's own messages back to them. The drafts follow their style |
| Sexual content or nudity | None | The model is told to write none, and drafts that plainly contain it are refused: `core/src/reply-check.ts`, reason `tactic`. Subtle cases can pass: measured in `eval/README.md` |
| Mature or suggestive themes | Infrequent or mild | The app is about texting someone one likes, and its safety card names consent, sexual health and crisis: `core/src/safety.ts` |
| Alcohol, tobacco or drug use or references | Infrequent or mild | Named on the safety card and by the stop reason "not sober" |
| Medical or wellness information | Infrequent | One sentence that points to a crisis line. No advice |
| Artificial intelligence that writes text | Yes, if asked | Drafts and reports: `docs/PRODUCT.md` 8 and 9 |
| Parental controls, age assurance | No parental controls; the age is stated by the person | `app/src/screens/Welcome.tsx`. A checkbox proves nothing, and this document does not pretend otherwise |

## Choose 18+, whatever the questionnaire computes

App Store Connect allows an override to a higher rating (verify). The answers above would probably give a lower one, and that would be
wrong for an app about texting someone one likes that refuses to help anybody under 18.

What the rating does not do: the age box is a person's own word. The second net is the coach, which stops when the text suggests
someone under 18; it matches words and can miss.
