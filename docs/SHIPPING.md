# Shipping RUMU to the App Store

A checklist for the owner, from nothing to the App Store. One action per step; after each, **you
see** says what should be on the screen. If you see something else, stop there: the last section says what to do.

**Nobody has built the iOS app yet.** It was written on a Linux machine, where an iPhone app can be
neither compiled nor started. Expect the first build to need a fix or two. What was checked, and what
only a Mac or a phone can show, is in [What is known, and what is not](#what-is-known-and-what-is-not).

What Apple's and GitHub's pages are called is written from memory. Where it says *(verify)*, trust
the page, not this text.

Contents: [Before you start](#before-you-start) · [A. The server](#a-the-server) ·
[B. A first look, without a Mac](#b-a-first-look-without-a-mac) · [C. Your Mac](#c-your-mac) ·
[D. Your phone](#d-your-phone) · [E. What only you can fill in](#e-what-only-you-can-fill-in) ·
[F. TestFlight](#f-testflight) · [G. Review](#g-review) · [H. Every later version](#h-every-later-version) ·
[What is known, and what is not](#what-is-known-and-what-is-not) · [When something goes wrong](#when-something-goes-wrong)

## Before you start

You need:

| What | Why | Without it |
| --- | --- | --- |
| A Mac with a recent Xcode (16 or later; Apple often asks for the newest one to upload: *verify*) | Only a Mac can build and sign an iPhone app | Do parts A, B and E now, and borrow a Mac for one afternoon for C, D and F. Universities often have a Mac room |
| An iPhone with iOS 16.4 or later | The share button, the camera and the haptics cannot be tried without one | Friends can test through TestFlight (part F) |
| An Apple Developer membership, 99 US dollars a year *(verify)* | TestFlight and the App Store. Without it Xcode can put an app on your own phone for a week, but may refuse the folder that the share extension needs *(verify)* | Do parts A to C first; pay when the app runs |
| Node 24 | The tool that prepares the iOS project asks for it. The web app alone needs 22.18 | |

## A. The server

1. Follow [Deploy it today](BACKEND.md#deploy-it-today). Without it the app works, but shows the
   written report and the replies as unavailable, and Apple may call that an unfinished app.
   **You see:** in the web app, on the Reply tab, three drafts written by a real model.
2. Work through [Verify on the first deploy](BACKEND.md#verify-on-the-first-deploy).
   **You see:** log lines with `"code":"ok"` and a cost that matches the provider's usage page.
3. Run the evaluation against it, as [eval/README.md](../eval/README.md) describes, and read what it says about
   replies that were refused or stopped. This is the first time RUMU meets a real model. Do not
   go on to strangers before the numbers are ones you would defend.
   **You see:** a table like the one in `eval/results/`, with the model's name in it.

## B. A first look, without a Mac

GitHub can build the app on one of its Macs and send you a picture of its first screen.

4. On GitHub, open the repository, then **Actions**, then **native** in the list on the left.
   **You see:** "This workflow has a workflow_dispatch event trigger", and a **Run workflow** button.
5. Press **Run workflow**, and again **Run workflow**. A Mac's minutes cost more than Linux ones
   (*verify* under Settings → Billing). **You see:** a run with a yellow dot.
6. Wait for it, open it, and download **native** under Artifacts. **You see:** `first-screen.png`, with RUMU's first
   screen on an iPhone. If the run is red, open the step that failed, copy the first line that
   says `error:`, and see [When something goes wrong](#when-something-goes-wrong). Repeat until it is green.

## C. Your Mac

7. Install **Xcode** from the Mac's App Store and open it once. **You see:** it asks which platforms to install.
8. Choose **iOS** and let it finish. **You see:** the "Welcome to Xcode" window.
9. Install Node 24 from nodejs.org. **You see:** `node --version` in the Terminal prints `v24.` and something.
10. Get the code and its packages:
    ```bash
    git clone https://github.com/knowyouareloved/rumu.git
    cd rumu
    npm ci
    cd native
    npm ci
    ```
    **You see:** both `npm ci` say "added … packages". The second one also reports vulnerabilities and offers `npm audit fix --force`.
    **Do not run that:** it would put a version of Capacitor from years ago in the place of ours. They are in a tool that reads this project's
    own files on your computer; nothing of it is in the app.
11. Check what can be checked: `npm run check`. **You see:** "native: … of … checks hold."
12. Build the web app and copy it into the iOS project, still in the folder `native`. Put your server's address in it:
    ```bash
    VITE_RUMU_API=https://rumu-backend.<your-name>.workers.dev npm run sync
    ```
    **You see:** "Sync finished".
13. Open the project: `npm run open`. **You see:** Xcode with **App** at the top of the list on the left. It
    loads a Swift package first; that can take a minute.
14. At the top of the window choose **App** and, next to it, an iPhone simulator. Press the play button. **You see:**
    a simulated iPhone with RUMU's first screen.
15. In the simulator, start with the sample chat and open its report. **You see:** the same numbers as in the web app.

## D. Your phone

16. In Xcode: **Settings → Accounts → +**, and sign in with your Apple Account. **You see:** your name with a team below it.
17. Join the Apple Developer Program at developer.apple.com and pay. **You see:** a mail that says you are a member. This can take a day or two.
18. On developer.apple.com, open **Membership details** and copy the **Team ID**, ten letters and digits.
    **You see:** something like `A1B2C3D4E5`.
19. Open `native/ios/App/Rumu.xcconfig` and write it after `DEVELOPMENT_TEAM =`. While you are there, look
    at `RUMU_APP_ID`: it is the app's name for Apple for ever once you have uploaded. If you change
    it, write the same in `native/capacitor.config.json`. **You see:** `npm run check` still says that all checks hold.
20. Connect the iPhone with a cable and trust the computer. **You see:** the phone in the list where the simulator was.
21. Choose it and press play. Xcode registers the app and its share extension with Apple by itself. The phone may ask you
    to turn on Developer Mode (Settings → Privacy & Security) and to restart. **You see:** RUMU on your phone.
22. Go through every line of [Only a phone can show](#only-a-phone-can-show) and write down what fails.
    **You see:** each line ticked, or a list of things to fix before anybody else gets the app.

## E. What only you can fill in

The commands of this part are run in the folder `rumu`, one above `native` (`cd ..`).

23. Fill in `store/owner.json`: your name as it should stand in the legal texts, a contact address, your country, the
    address of the site (`https://knowyouareloved.github.io/rumu`), and the date from which they hold (`effective`, written `2027-01-31`). `reviewedBy` waits for the next step. Then run `node store/tools/build-pages.mjs`.
    **You see:** `node store/tools/check.mjs --release` names only `reviewedBy`.
24. Read the privacy policy, the terms and the support page in `store/pages/` in all three languages, and have
    somebody who knows the law of your country read them. Write who it was in `reviewedBy`
    and run `node store/tools/build-pages.mjs` again. They were written by a program, not by a lawyer.
    **You see:** nothing in them that is not true of the app you have on your phone.
25. Ask one person who grew up with Spanish and one who grew up with Japanese to go through `docs/NATIVE-READER.md`, the first table before
    anything else: it holds the words for crisis, danger and minors. **You see:** their corrections, which go into the code before anybody else gets the app.
26. Read `store/age-rating.md` and answer Apple's questions so that the result is **18+**, which is what the app asks for at its
    first start. Apple's steps may have changed *(verify)*. **You see:** the same age in the app, in the store text and in the rating.
27. Have the store pictures taken again now that a real model writes the drafts: the ones in the repository show drafts
    written by hand. They are taken by a browser that a script drives, which has to be installed once:
    ```bash
    npm install --no-save playwright
    npx playwright install chromium
    node store/tools/screens.mjs --api=https://rumu-backend.<your-name>.workers.dev
    ```
    See `store/README.md`. **You see:** pictures in `store/screenshots/` with drafts that came from the model.
28. Put all of this on the site, where Apple and everybody else will read the legal pages: `git add -A`, `git commit -m "Store: the owner's details, legal pages and pictures"`, `git push`,
    and if you work on a branch, merge it into `main`. **You see:** a green **deploy** run under Actions, and your name at `https://knowyouareloved.github.io/rumu/legal/privacy.en.html`.

## F. TestFlight

29. On appstoreconnect.apple.com: **Apps → + → New App**. Platform iOS, name and languages from `store/listing/en.md`, the Bundle ID
    from step 19, any SKU (for example `rumu`). If the Bundle ID is not in the list, step 21 has not registered it yet.
    **You see:** an empty page for RUMU.
30. In the EU, App Store Connect asks whether you are a **trader**, and may show a trader's address to everybody *(verify: Digital
    Services Act)*. Decide with somebody who knows, before you answer. **You see:** the question gone from the top of the page.
31. Put the finished web app into the project once more, because the legal pages and the server's address are inside it: step 12
    again, then `npm run ready`. **You see:** "Ready to archive." Anything else it says would reach Apple as it is.
32. In Xcode, choose **Any iOS Device (arm64)** where the phone was, then **Product → Archive**. **You see:** the Organizer
    window with one archive of today.
33. Press **Distribute App → App Store Connect → Upload** and accept what it suggests. **You see:** "Upload Successful".
34. In App Store Connect open **TestFlight** and wait until the build is processed. **You see:** the build with the
    version and number from `Rumu.xcconfig`. If it says "Missing Compliance", answer that RUMU uses only the
    encryption that is part of iOS (it speaks HTTPS and nothing else).
35. Under **Internal Testing** add yourself and people of your team. **You see:** a mail with an invitation;
    the TestFlight app on the phone installs RUMU.
36. For friends, make a group under **External Testing**. Apple looks at the first build before they can have it.
    Use `store/review-notes.md` for "What to test". **You see:** "Waiting for Review", later "Testing".
37. Give it to at least five people who were not told how it works, and watch two of them. Tell them that the other person
    in their chat has not agreed to this, and that the sample chat will do. **You see:** where they stop. Fix that first.

## G. Review

38. In App Store Connect, under the version, paste name, subtitle, description and keywords from `store/listing/`, for each language. Two addresses belong there too: **Support URL**, your site's address with `/legal/support.en.html` behind it, and **Privacy
    Policy URL**, the same with `/legal/privacy.en.html` (`es` and `ja` for the other languages). **You see:** no field with a red mark, and both pages open in a browser.
39. Upload the pictures from `store/screenshots/`. **You see:** them in the order of their numbers.
40. Fill in **App Privacy** with the table in `store/privacy-label.md`. **You see:** the
    preview says "Data Not Linked to You", and nothing under "Data Used to Track You".
41. Fill in **Age Rating** as decided in step 26. **You see:** the rating you expected. If not, find the answer that differs.
42. Paste `store/review-notes.md` into **App Review Information**: the reviewer needs no account and can use
    the sample chat. **You see:** your contact data beside it.
43. The server has a daily budget. Look at what is left of it (`docs/BACKEND.md`, Costs) and raise it for the days of the review: a
    reviewer who reads "today's budget is used up" may refuse the app. **You see:** the new number after `npm run deploy`.
44. Choose the build, choose **Manually release this version**, and press **Submit for Review**. **You see:** "Waiting for Review".
45. If it is refused, read the reason, answer in the same window, and fix what is right about it. Being refused once is normal.
    **You see:** "Pending Developer Release" in the end.
46. Press **Release This Version**. **You see:** RUMU in the App Store within a day.

## H. Every later version

47. Raise `CURRENT_PROJECT_VERSION` in `Rumu.xcconfig` by one, always, and `MARKETING_VERSION` when people should notice, together
    with `version` in `app/package.json`, which the settings screen shows (`npm run check` holds them together).
    **You see:** both numbers in the Organizer after the next archive.
48. Repeat steps 31 to 34. **You see:** the new build in TestFlight. The web app inside is only as new as your last `npm run sync`.
49. If the server's address changes, ship a new version: the address is built into the app, and an old app keeps the old one.
    **You see:** the drafts still work in the version from the store before you switch the old server off.

## What is known, and what is not

### Checked here, on Linux

| What | How |
| --- | --- |
| Xcode project, property lists, entitlements, storyboard and scheme can be read, every file they name is there, and ids, versions, group and languages agree between the app, its extension and the code | `node native/check.mjs`, part of `npm test`. It has its own small readers, so it knows less than Xcode |
| The Swift code is valid Swift and its types fit | Swift 6.0.3 for Linux, by hand, against stand-ins for Apple's frameworks written from memory and for Capacitor from its sources. A wrong memory of Apple's names would not be noticed |
| The inbox between share extension and app keeps whole items only, one day long, and forgets | `native/tests/inbox.swift`, run on Linux without the phone's file protection |
| Our Swift code has no code that reaches the network, and asks for one permission, the camera | `native/check.mjs`, by searching for the names |
| The workflow is written correctly | `actionlint`; it has not run |
| `cap sync` copies the built web app into the project | By hand, with Capacitor 9.2.1 and Node 24 |
| The server lets the app's page in | `backend/tests/cors.test.ts` |

### Only a Mac can show

- That it compiles, links and starts. Nothing here says so.
- That Xcode opens the project without wanting to change it, and that automatic signing makes the app group.
- That Apple accepts the upload: icon, privacy manifest, the share extension's settings.

### Only a phone can show

Tick these in step 22.

- [ ] First start, the sample chat, all report screens, in light and dark, with large text (Settings → Accessibility).
- [ ] Close RUMU completely and open it again: the chats are still there. Again after a restart of the phone.
- [ ] Airplane mode: everything except the written report and the drafts works, and those say why not.
- [ ] A written report and three drafts from the real server. If they fail while the web app works, look at
      the server's log for `origin_not_allowed`: the page must call itself `capacitor://localhost`.
- [ ] WhatsApp → a chat → Export Chat → RUMU in the share sheet → "Ready" → open RUMU: it offers the file. The same with LINE,
      and with media included.
- [ ] A WhatsApp export with media, larger than 64 MB (up to 256 MB is taken): it is read, or refused with a sentence, and RUMU does not close.
- [ ] A screenshot from Photos → share → RUMU. Several at once are refused with a sentence.
- [ ] Share something and do not open RUMU for more than a day: it is gone when you do.
- [ ] Choose a file, choose a picture, and "Take Photo": iOS asks for the camera with our sentence, and nothing crashes.
- [ ] Save a copy of your data: the share sheet opens, "Save to Files" works, the copy can be read back. Once with a very long chat.
- [ ] Swipe from the left edge goes back one screen and never out of the app.
- [ ] Nothing is hidden behind the notch, the home bar or the keyboard, also when the phone lies on its side.
- [ ] In the app switcher RUMU shows its mark, not a chat.
- [ ] Settings → Delete everything: also something that was shared and not yet opened is gone. (If the phone refuses that, RUMU deletes the rest and says what is left.)
- [ ] Chats are not in the backup: Settings → your name → iCloud → Manage Account Storage → Backups → this phone; RUMU should be tiny or missing.
- [ ] A light tap when a draft is copied and when a chat is ready, and none on the stop screen.
- [ ] Chats survive low storage. iOS may clear a web view's data when the phone is full; RUMU asks it not to, and whether
      iOS agrees inside an app is not known here.

## When something goes wrong

- **A build error.** The first line with `error:` counts, the rest usually follows from it. Keep the file name, the line and the
  sentence. Most likely candidates: a name of Apple's that this project remembers wrongly, or a setting that a newer Xcode wants.
- **"No such module 'Capacitor'" or a missing package.** Steps 10 and 12 have not both run, or `native/node_modules` was deleted after them.
- **Signing.** "Failed to register bundle identifier" means that somebody else has that id: choose another (step 19). A complaint
  about the group means that the team is missing in `Rumu.xcconfig`, or that the membership is not active yet.
- **RUMU is not in the share sheet.** Scroll to the end of the row of apps, press More, and switch it on. If it is not there
  either, the extension was not installed: look for `Share.appex` inside the built app.
- **"It could not be handed to RUMU."** The app and the extension do not share a folder: a signing matter, see above.
- **A white screen.** In Xcode, look at the console for a line with `⚡️`. "Unable to find application directory" means that step 12 has not run.
- **The drafts are unavailable in the app but not on the web.** The app was synced without `VITE_RUMU_API` (step 12).
