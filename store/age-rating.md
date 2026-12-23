# Age rating: the answers, and what proves them

Apple's questionnaire changes. The questions below are from memory of its topics: **verify** each in App Store
Connect (App information, Age Rating) and answer the wording you find there.

**Verify first:** as far as this document's author recalls, Apple replaced 12+ and 17+ in 2025 with 13+, 16+ and 18+.
If so, "17+" no longer exists as a store rating. RUMU's own age box says 17.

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

## Recommendation

Choose the **higher** rating than the questionnaire computes (App Store Connect allows an override to a higher rating,
verify). The answers above would probably give a low one, and that would be wrong for an app about dating that refuses to help people under 18.

**A decision for the owner: 17 or 18.** The age box asks for 17. The reply helper refuses to help with flirting as soon as anything
suggests someone under 18. A 17-year-old therefore passes the door and meets a stop that never lifts. Three ways out:

1. **Make the box 18** (recommended). One rule everywhere, and it matches a store rating of 18+. It changes `age.*`, `settings.age` and `promise` words, the terms, and this file.
2. Keep 17 for the numbers and tell people of 17 at the reply helper why it stops. Honest, but it asks minors to identify themselves.
3. Leave it. Not recommended: it is a contradiction a reviewer can find in two minutes.
