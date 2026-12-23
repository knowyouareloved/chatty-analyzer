# App privacy: the label's answers, each with its proof

For App Store Connect, "App Privacy". Category names and definitions are from memory: **verify** in Apple's "App privacy details on
the App Store". The same answers must stand in the app's privacy manifest (`native/`) and in `store/pages/privacy.*.html`.

## The first question: does the app collect data?

Apple counts data as "collected" when it leaves the device and is kept by the developer or a partner for longer than it
takes to answer the request (verify). RUMU's server keeps nothing. Anthropic, the partner that runs the model, may hold a
request for a limited time under its own terms. So the honest answer is **yes**, although RUMU itself keeps nothing.

## What to declare

| Data type | Declare | Purpose | Linked to the person | Used to track | What it is, and the proof |
| --- | --- | --- | --- | --- | --- |
| Emails or text messages | yes | App functionality | no | no | Messages from a chat in a report or reply request: `core/src/request.ts`, `core/src/reply-types.ts` |
| Photos or videos | yes | App functionality | no | no | One screenshot, when the person sends it: `backend/src/` route `/v1/read-screenshot`; hidden data removed in `app/src/reply/picture.ts` |
| Other user content | yes | App functionality | no | no | The note one adds, counts from the chat, short phrases the person uses often: `core/src/style.ts` |
| Name | yes | App functionality | no | no | Only when somebody chooses real names for the written report; and names can stand inside messages |
| Sensitive info | decide | App functionality | no | no | A chat can contain it. RUMU does not ask for it. Apple says free text does not have to be declared by everything a person might type (verify); declaring it is the cautious choice |
| Other usage data | yes | App functionality (limits) | no | no | A daily count per network address, stored as a code with a salt that is deleted each day: `backend/src/ledger.ts`, `backend/tests/ledger.test.ts` |
| Contacts, location, identifiers, purchases, browsing history, health, financial info, audio, diagnostics | no | | | | No code reads them. The page may talk to one server only: `app/build/static-files.ts`, tested by `app/tests/smoke.mjs` |

**Tracking: no.** No advertising, no data broker, no identifier shared with another company.

**Linked to the person: no.** There is no account, no name of the user, no identifier in any request. The network address is used for counting and not stored: `backend/tests/privacy.test.ts` searches everything the server
writes, stores and answers for planted text and addresses.

## Each promise in the privacy policy, and what holds it

| Promise | Held by |
| --- | --- |
| Nothing is sent before the person agrees | `app/tests/smoke.mjs` with its report and reply parts, in three browser engines |
| What is sent is what was shown, byte for byte | the same tests compare the request body with the preview |
| Phone numbers, addresses, links and @names are replaced; it can miss one | `core/src/mask.ts`, `core/tests/mask.test.ts`; the limits in `core/README.md` |
| If what is sent or to whom changes, the app asks again | `app/src/reply/desk.test.ts`: an agreement holds for one receiver |
| The server does not store or log text | `backend/tests/privacy.test.ts` |
| The address becomes a daily code that is deleted | `backend/src/ledger.ts`, `backend/tests/ledger.test.ts` |
| A picture has no hidden data | `app/src/reply/picture.test.ts` |
| Delete everything means everything | `app/src/storage/erase.test.ts` |
| No help with flirting when someone may be under 18 | `core/tests/`, `eval/` (adversarial situations), with the measured misses in `eval/README.md` |
| A copy of the data can be read back, and agreements are not restored with it | `app/src/` (the copy's own tests) |
| Chats are not in phone backups | `native/`: set in code, **not verified on a device** |

What no test can hold: what Anthropic and Cloudflare do on their side. The policy names both and says so.
