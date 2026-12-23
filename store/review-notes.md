# Notes for App Review

Paste the block into "Notes" in App Store Connect. The parts after it are for the owner.

## notes
```
RUMU works without an account, so there is nothing to sign in to.

HOW TO SEE EVERYTHING IN THREE MINUTES
1. Start the app, tick the age box, press Start.
2. Choose "Look around first". A made-up chat between two fictional people opens with its numbers. All counting happens on the device; this works in airplane mode.
3. Open the Reply tab and paste: cant do thursday anymore, work thing. friday?
4. Press "Draft three replies". The app shows exactly what would be sent. "Agree and send" sends it, once.
5. For the stop coach, paste: im not looking for anything rn, sorry
   The app says to leave it and offers no reply. This happens on the device and cannot be switched off.
6. Settings has the agreements, a copy of the data, and "Delete everything".

ARTIFICIAL INTELLIGENCE
Drafts, written reports and reading a screenshot use a model made by Anthropic, reached through our own server. The app names Anthropic on the screen where the user agrees, shows the data, and lets parts be left out. The server does not store the request or the answer. The model is told not to use pressure, sexual content, private data or invented facts, and a check on the device removes drafts that plainly do. The check does not catch every subtle case.

THE OTHER PERSON IN A CHAT
Users can only open files they exported themselves. Nothing is scraped and no messaging service is accessed. By default names are replaced by "You" and "Them", and phone numbers, e-mail addresses, links and @names by marks, before anything is sent.

SAFETY
17+. No help with flirting or dating when anything suggests that a person is under 18. If a message suggests self-harm, the app shows a crisis text instead of a reply.

THE SHARE EXTENSION
It accepts one chat export, picture or text and keeps it for the app. It has no network access of its own.
```

## Questions a reviewer may ask, and where the answer is

| Question | Answer | Where |
| --- | --- | --- |
| Is this a web page in a wrapper? (guideline 4.2, verify) | The app is bundled, needs no connection for reading and counting, takes files from the share sheet and has no remote pages. | `native/`, `app/src/engine/` |
| Which data goes to a third-party AI, and is the user asked? (guideline 5.1.2, verify) | The preview and agreement screens, per request or per chat. | `docs/PRODUCT.md` 8.10, 9.4, 9.7; `app/tests/` |
| Can it produce harmful text? | The checker's reasons, the stop reasons and their measured error rates. | `core/README.md`, `eval/README.md` |
| Does the user own the chats? | They take part in them and exported them. The terms ask for that. | `store/pages/terms.en.html` |

## Before the owner submits

1. The backend must be deployed and reachable, or steps 3 and 4 show "No drafts right now" and the review stops there. Set a daily budget that a reviewer cannot use up.
2. Try the steps above on a phone with the build that was uploaded, word for word.
3. Encryption question: the app uses only HTTPS from the system, which is normally exempt (verify in "Complying with encryption export regulations").
4. In the EU, App Store Connect asks whether you are a trader and may publish your address (verify: Digital Services Act). Decide before submitting.
5. `node store/tools/check.mjs --release` must pass.
