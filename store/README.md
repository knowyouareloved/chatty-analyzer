# store/

Everything the App Store asks for that is not the app itself.

| Path | What it is |
| --- | --- |
| `listing/<lang>.md` | Name, subtitle, promotional text, keywords, description, first release note |
| `review-notes.md` | What to tell App Review, questions they may ask, what to do before submitting |
| `age-rating.md` | Answers to the age questionnaire with their proof |
| `privacy-label.md` | Answers for "App Privacy" with their proof, and what holds each promise of the policy |
| `pages/` | Privacy policy, terms and support page in three languages, generated. The app ships them as `legal/` |
| `owner.json` | What only the owner knows: name, contact, country, site, date, who reviewed the legal texts. Empty today |
| `screenshots/<lang>/` | Five pictures per language, 1320 x 2868, taken from the real app |
| `tools/` | The scripts below |

```bash
node store/tools/build-pages.mjs        # after changing pages-text.mjs or owner.json
node store/tools/check.mjs              # lengths, banned words, languages in step, pages up to date
node store/tools/check.mjs --release    # the same, and refuses while owner.json has gaps
node store/tools/screens.mjs            # needs Playwright; writes screenshots/ and docs/screens/reply*.png
node store/tools/screens.mjs --api=https://rumu-backend.<your-name>.workers.dev   # drafts from the real model
```

Two things to know:

- **The three drafts on the screenshots are written by hand** (`tools/drafts.mjs`) and pass the app's real checker. No
  real model has drafted a reply yet. Take the pictures again with `--api` before release: a store picture must
  show what the app does. Look at every one of them; the model's drafts differ each time.
- **Everything about Apple's rules is from memory** and marked "verify" where it stands: field lengths, picture sizes,
  the wording of the questionnaires, guideline numbers.
