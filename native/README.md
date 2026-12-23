# native/

RUMU for iOS: the built web app in a small shell made with [Capacitor](https://capacitorjs.com). How to build
and ship it, step by step: [docs/SHIPPING.md](../docs/SHIPPING.md).

**Nobody has built it yet.** It was written without a Mac. What was checked and what was not is listed at the end of that document.

| Path | What it is |
| --- | --- |
| `ios/App/Rumu.xcconfig` | The four settings an owner touches: team, app id, version, build number |
| `ios/App/App/` | The app: Capacitor's web view, the cover for the app switcher, chats kept out of backups |
| `ios/App/App/ShellPlugin.swift` | All that the web app can ask of the phone. Its other side is `app/src/native/shell.ts` |
| `ios/App/Share/` | The share extension: takes one export, picture or text, and closes |
| `ios/App/Shared/Inbox.swift` | The folder between the two |
| `generate.mjs` | Writes the words from `docs/PRODUCT.md` and the pictures from `design/brand/png` into the project |
| `check.mjs`, `pbxproj.mjs`, `plist.mjs` | What can be checked without a Mac |
| `ready.mjs` | Whether what was copied in last may go to Apple |
| `tests/` | The checker against planted faults; the inbox, for any machine with Swift |

```bash
npm test              # no install needed: the checks, and the checks of the checks
npm run generate      # after a change of words or icons
npm ci                # needs Node 24, like the next two
npm run sync          # builds ../app and copies it in
npm run ready         # what still stands between this and an upload
npm run open          # opens Xcode; needs a Mac
```

This folder has its own `package.json` and is not one of the repository's workspaces: Capacitor's tools bring some ninety packages that
nobody needs who works on the web app, the core or the server.

No Capacitor plugin is used. The shell does six small things (what was shared, done with it, clear, write a file and offer it, a light tap),
and the hundred and twenty-odd lines of Swift for them can be read, unlike a plugin for each. The project files that Capacitor generated are kept as they
came where nothing had to change; `cap sync` rewrites only `public/`, `capacitor.config.json`, `config.xml` and `CapApp-SPM/`, and all
but the last are left out of the repository.
