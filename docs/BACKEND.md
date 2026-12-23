# The backend

A small Cloudflare Worker that puts one question at a time to a language model for the app: write
the [narrative](ARCHITECTURE.md) (in the app's words, the written report), suggest replies to one
message, or read the text in one screenshot. It exists for a single reason: the model provider's
key cannot live in a web page. It has no accounts, no database of chats and no memory of what it
was asked.

Contents: [What it does](#what-it-does) · [Privacy](#privacy-and-how-each-promise-is-tested) ·
[Costs](#costs) · [Deploy it today](#deploy-it-today) · [Turning it off](#turning-it-off) ·
[Verify on the first deploy](#verify-on-the-first-deploy) · [Developing](#developing)

## What it does

```
app (after the user agreed)                    Worker                          provider
   │  POST /v1/…  ─────────► origin allowed? settings complete? this job on?
   │                         size? shape? (a picture: kind, bytes, pixels)
   │                         ledger: client under its limit? money left today?
   │                         set the worst case aside ─────► one call, with a time limit
   │                         settle the real cost    ◄────── JSON, or a reason why not
   │  ◄── answer ────────────┘
   ▼
checkNarrative, checkReplies on the device: only what holds is shown.
A screenshot's text goes to the user, who corrects it before anything else happens.
```

| Route | Body | Answer |
| --- | --- | --- |
| `POST /v1/narrative` | `NarrativeRequest`, up to 128 KiB | `{ v: 1, narrative, model, usage }` |
| `POST /v1/replies` | `ReplyRequest`, up to 32 KiB | `{ v: 1, replies, model, usage }` |
| `POST /v1/read-screenshot` | `{ v: 1, image: { type, data } }`: JPEG or PNG as base64, up to 1 MiB and 2,000 pixels a side | `{ v: 1, reading: { v: 1, messages: [{ sender, text }] }, model, usage }`; no messages when the picture shows none |
| `GET /v1/health` | none | `{ ok: true, v: 1, features: { narrative, replies, screenshot } }` with true for what is switched on, or 503 when nothing can be answered (no key, no prices, all off) |

The request and answer types are the core's (`core/src/narrative.ts`, `core/src/reply-types.ts`);
`usage` is `{ input_tokens, output_tokens }`. All three jobs run through the same code
(`src/ask.ts`), so what is said below about limits, money and privacy holds for each of them.

Every refusal is `{ error: { code, message, retry_after_s?, scope? } }`:

| Code | HTTP | When |
| --- | --- | --- |
| `bad_request` | 400, also 404, 405, 415 | Not the agreed shape; unknown address, method or content type |
| `origin_not_allowed` | 403 | The page is not in `ALLOWED_ORIGINS`. Such a page gets no CORS header, so its script sees a network error, not this code |
| `too_large` | 413 | Over the size of the route, or a limit inside it (`src/validate.ts`, `REPLY_LIMITS` in the core, `src/image.ts`) |
| `refused` | 422 | The model declined |
| `rate_limited` | 429 | This client asked too often; `scope` says whether its hour or its day is used up, `retry_after_s` when to come back |
| `upstream_failed` | 502, also 500, 503 | The provider failed, was busy, took too long or did not finish; too many calls are running for what is left of the budget (`retry_after_s: 15`); or the backend, or this job, is off or not set up |
| `budget_exhausted` | 503 | The daily spend cap is reached by what was really spent, no prices are set, or the ledger cannot be reached |

The code, in `backend/src/`:

| File | What |
| --- | --- |
| `worker.ts` | Routes, origins, one log line per request. The network, the clock and the log are passed in |
| `body.ts`, `validate.ts`, `image.ts` | Size limit while reading; check of the shape, of the picture. Extra fields are refused |
| `endpoints.ts`, `jobs.ts` | One entry per route: its address, size limit, check, prompt and schema |
| `ask.ts` | Ledger, model, bill, in that order. The only place that spends |
| `upstream.ts`, `schema.ts` | The provider's request and answer. The only place that knows them |
| `ledger.ts`, `client.ts`, `cost.ts` | The Durable Object: spend cap, each client's part and rate limits |
| `config.ts`, `cors.ts`, `errors.ts`, `log.ts` | Settings, allowed origins, codes, the shape of a log line |

Decisions worth knowing:

- **The Worker does not check the claims.** The device does, against what it counted and sent
  itself. A backend that vouched for the text would have to be trusted; this one need not be.
  The one exception is the shape of a screenshot's reading, because the device has nothing to
  compare it with: what is not a list of messages is an error, and whether it is right the user says.
- **A picture is judged by its header.** Its kind and length are checked before anything is
  decoded, then only its first 64 KiB are, to see that it is what it says and how many pixels it
  has (which is what it costs). The Worker does not look at the picture, change it or remove
  anything from it: the app does that before the user sees the preview, by drawing it anew, which
  drops the camera's data and the place it was taken.
- **The model may say "leave it".** An answer with `stop` is a normal answer, costs what it cost
  and counts as a request. The log then holds `"stopped": true` and never the reason: "crisis"
  beside a time would already say something about a person.
- **The fakes are held to the real checkers.** `checker.test.ts`, `replier.test.ts` and `reader.test.ts`
  run them on requests the core builds, so what the app is tested against is what it will refuse.
- **One call, no retries.** A retry could be paid for twice, and the person has a button.
- **One Durable Object instead of KV.** KV is eventually consistent: requests arriving together
  could each see money that only one of them can have. The object handles one at a time.
- **The model has no tools** and sees one request. Text in a chat that tries to give it orders
  can at worst spoil that chat's own narrative, and the device checks the result.

## Privacy, and how each promise is tested

| Promise | How it is kept | Test |
| --- | --- | --- |
| No request or answer content is stored | The only storage is the ledger: a date, a random salt, amounts of money, counters | `privacy.test.ts` puts a marker in every free text a request can carry and inside the picture, ends the request in 17 different ways on each of the three routes and searches everything that was written |
| No content is logged | One line per request, whose type holds only numbers and fixed words. Error texts from the provider are dropped unread; exceptions are logged as "unexpected" without their message | Same test, over every `console` method. It also fails if any other file uses `console` |
| Refusals do not repeat the request | Messages name the field ("excerpts[3].text"), never its value | Same test, and `validate.test.ts` |
| Your address is not kept | See below | `ledger.test.ts`, `privacy.test.ts` |
| Only the app's own site can ask | Exact match with `ALLOWED_ORIGINS`; no wildcard is accepted; no cookies or credentials | `cors.test.ts`, `worker.test.ts` |
| The text goes to one place | The provider's address is fixed in the code, and redirects are not followed | `upstream.test.ts` |

**What identifies a client.** Counting needs to tell clients apart, and the network address is
all there is. The Worker cuts it to a network (IPv4 whole, IPv6 to its first 56 bits) and the
ledger turns that into a SHA-256 hash with a random salt. The address is never written. The salt
is made fresh each UTC day and deleted with everything else when the day ends, by an alarm if no
request comes. While the salt exists, somebody with access to the Cloudflare account could test
whether a known address asked today; afterwards nobody can. People behind one shared address
(a campus, an office) share one allowance.

**What this does not cover**, and the app must say:

- The text goes on to the model provider, Anthropic, which handles it under its own terms and
  may hold it for a limited time. The Worker cannot promise anything on its behalf.
- Cloudflare carries the traffic and decrypts it to run the Worker. `wrangler.toml` turns off
  its automatic record of each request, which would include addresses.
- An origin check stops other web sites, not a program that lies about its origin. Such a
  program is held by the rate limit and the daily cap.
  The evaluation run is such a program, with permission: it presents the app's origin
  (`RUMU_EVAL_ORIGIN`, see eval/README.md) and is counted like any other client.

## Costs

Two settings hold the bill, and both fail closed.

**The daily cap** (`DAILY_BUDGET_USD`, default 1, all users and all three jobs together, UTC days):

1. Before a call, the most it can cost is set aside: the job's `…_MAX_OUTPUT_TOKENS` at the output price,
   plus, at the input price, one token for every two bytes of text and one for every 500 pixels of a picture. If that does not fit in
   what is left of today, nobody is called. If the money is really gone the answer is
   `budget_exhausted` until midnight; if it is only set aside for calls still running, it is
   `upstream_failed` with "try again in 15 seconds", because most of it comes back.
2. After it, the real cost (the provider's own token counts times your prices) replaces that.
3. If the answer never came (time limit, broken line), the provider may still charge, so the
   worst case stays counted. If the provider refused with an error status, nothing is counted.

So calls that run at the same moment cannot overspend together, and a crash can only make the
cap bite early. The one way past it is a text that needs more than one token per two bytes: that
call may cost more than was set aside, the real cost is counted, and the next one is refused.

**Prices** (`PRICE_INPUT_USD_PER_MTOK`, `PRICE_OUTPUT_USD_PER_MTOK`) are dollars per million
tokens for the model in `MODEL`, written with a point (`3` or `0.8`). They have no default,
because a wrong guess would make the cap wrong: until both are set, every request is refused.
Copy them from the provider's price list, and **change them whenever you change `MODEL`**.

### What one use costs

`npm run cost -w backend` builds the calls the Worker would make for the repository's fictional chats in three
languages and measures them. This is what it found:

<!-- cost table: npm run cost -w backend -- --write -->
| One use | Measured on | Text sent, bytes (median, most) | Input tokens, low to high | Output tokens, low / high / limit |
| --- | --- | --- | --- | --- |
| narrative | 12 requests | 19,873, 21,953 | 5,000 to 7,950 | 500 / 6,000 / 12,000 |
| replies, no chat | 9 requests | 8,613, 9,849 | 2,200 to 3,450 | 200 / 2,000 / 4,000 |
| replies, with a chat | 27 requests | 9,493, 10,765 | 2,400 to 3,800 | 200 / 2,000 / 4,000 |
| screenshot | 1 request | 2,037, 2,037 | 2,050 to 2,350 | 50 / 2,000 / 4,000 |
<!-- end -->

How to read it. The **bytes** are measured: prompt, schema and request together. The **tokens** are not: we have
no tokenizer of the provider's here, so the input is a range from one token for 4 bytes (plain English) to one for 2.5 (numbers,
Japanese). A picture is counted as one token for 750 pixels, at the 723 × 1,568 pixels a phone's screenshot
has when the app sends it (from memory: *verify*). The low output is the length of the fakes' answers; the high one is
half the limit, for a model that thinks before it writes; the limit is the most that is ever paid for.

Cost of one use, with your prices P_in and P_out in dollars per million tokens:

```
dollars = (input tokens × P_in + output tokens × P_out) / 1,000,000
```

To see money instead of tokens: `npm run cost -w backend -- --in <P_in> --out <P_out> --budget <dollars a day>`.
With made-up round prices, 2 and 10, and one dollar a day, that prints 1.5 to 7.6 cents for a narrative (13 to 67 a day),
0.7 to 2.8 for three replies (36 to 147) and 0.5 to 2.5 for a screenshot (40 to 217). The ranges are wide
because the model's thinking is unknown. **After the first day, replace the guess by your own log**: every line has
`input_tokens`, `output_tokens` and `cost_micro_usd`.

What changes the bill most, in this order:

1. **How much the model thinks.** If `output_tokens` is far above the low column, set `REPLIES_EFFORT` and `SCREENSHOT_EFFORT`
   to `"low"`, then `NARRATIVE_EFFORT` to `"medium"`, and run the evaluation again to see what it does to quality.
2. **The longest answer.** The limits decide how much is set aside, and so how many people can ask in the same minute. With $1 a
   day some twelve replies can run at once. If no answer comes near its limit in a week, lower the limit.
3. **The prompt.** Most of a reply's input is the same instructions every time. The provider can keep repeated text ready for less money
   ("prompt caching"); the Worker does not ask for that yet, and would count it at the full price, which is safe.

**Per client**, each job on its own:

| | an hour | a day |
| --- | --- | --- |
| `NARRATIVE_PER_HOUR`, `NARRATIVE_PER_DAY` | 5 | 15 |
| `REPLIES_PER_HOUR`, `REPLIES_PER_DAY` | 40 | 80 |
| `SCREENSHOT_PER_HOUR`, `SCREENSHOT_PER_DAY` | 15 | 30 |

Requests refused for their shape, for the budget or by this limit are not counted; calls that fail
at the provider are.

`CLIENT_DAILY_USD` (0.40) is the part of the daily cap one client may take, over all jobs, counted
the same way: worst case first, real cost after. It is what keeps one person from emptying the day
for everybody else. A job whose longest answer costs more than this, or than the daily cap, is not
offered at all: the health check says false for it and the log names the setting.

A client is a network address (see above). Everybody on one campus, office or home network shares
these numbers; somebody who changes networks starts again. Only the daily cap holds against that.

**What was tried against it.** `load.test.ts` sends two thousand requests at once over the three
routes, with a provider that is busy, loses its answers or stops half-way, a ledger that is stopped in
the middle of its work, storage that fails and midnight in between. After every write the day, each
client's part and the provider's own bill are compared with their limits. This was done with
fakes in Node, not on Cloudflare.

**What it does not hold.** The day ends at midnight UTC, so two days' budgets can be spent in
the minutes around it. The Worker's requests themselves cost Cloudflare money or quota even when
they are refused; see your plan's limits and its rate-limiting rules (verify in the dashboard).

The cap is this Worker's own arithmetic. **Also set a monthly spend limit in the provider's
console**: it is the only limit that holds if the key leaks or a price here is wrong.

## Deploy it today

For the owner. No Mac needed, no credit card at Cloudflare *(verify: Workers' free plan and Durable Objects with SQLite)*, a few
dollars of credit at the model provider. One action per step; after each, **you see** says what should happen.

The commands are typed into a **terminal**: on a Mac or Linux the app called Terminal, on Windows **Git Bash**, which comes with Git for
Windows (git-scm.com). In PowerShell or the old command prompt, steps 13 to 15 do not work as written. Stay in one window: step 13
sets two words that the next steps use. Where a command has `<…>` in it, put your own value there, without the `<` and `>`.

1. Make sure that Node 22.18 or later is there. **You see:** `node --version` prints `v22.18` or higher.
2. Get the code:
   ```bash
   git clone https://github.com/knowyouareloved/rumu.git
   cd rumu
   npm ci
   cd backend
   ```
   If you have it already: `git pull && npm ci && cd backend`. **You see:** "added … packages". If npm offers `npm audit fix`, do not run it:
   it changes the versions that were tested.
3. Make a free account at cloudflare.com. **You see:** its dashboard.
4. Open platform.claude.com, make an account and buy the smallest amount of credit. **You see:** your balance.
5. There, set a **monthly spend limit** *(verify: Settings → Limits)*. It is the only limit that still holds if everything below goes wrong.
   **You see:** the limit next to this month's spending.
6. There, open the price list and find the model named in `MODEL` in `wrangler.toml` (`claude-sonnet-5-6`). Write its two prices,
   dollars per million tokens, into `wrangler.toml`: `PRICE_INPUT_USD_PER_MTOK = "…"` and `PRICE_OUTPUT_USD_PER_MTOK = "…"`.
   **You see:** `npm run cost -- --in <first> --out <second>` tells you what a reply will cost.
7. In the same file set `DAILY_BUDGET_USD` to what you accept losing on a bad day. `"1"` is a good first week.
   **You see:** `npm test` still passes. It also notices a price it cannot read (`3,00` instead of `3.00`).
8. Build it once without sending anything: `npm run deploy:check`. **You see:** "Total Upload: about 100 KiB" and "--dry-run: exiting now."
9. Log in: `npx wrangler@4.176.2 login`. **You see:** a page in the browser that asks for access; after **Allow**, "Successfully logged in".
10. Deploy: `npm run deploy`. The first time it may ask for a name for your `workers.dev` address. **You see:** the address,
    `https://rumu-backend.<your-name>.workers.dev`. It answers, but refuses everything: it has no key yet.
11. In the provider's console create an API key for this backend alone. **You see:** the key, once.
12. Give it to the Worker: `npx wrangler@4.176.2 secret put ANTHROPIC_API_KEY`, and paste it into the hidden prompt. Never
    put it in a file, a commit, a chat or a GitHub variable. **You see:** "Success! Uploaded secret ANTHROPIC_API_KEY".
13. Ask it how it is:
    ```bash
    API=https://rumu-backend.<your-name>.workers.dev
    ORIGIN=https://knowyouareloved.github.io
    curl -i $API/v1/health
    ```
    **You see:** `200` and `{"ok":true,"v":1,"features":{"narrative":true,"replies":true,"screenshot":true}}`. A `503`, or a
    `false`: see [When it says no](#when-it-says-no).
14. Check that strangers are refused: `curl -i -H 'Origin: https://example.org' $API/v1/health`. **You see:** `403` and `origin_not_allowed`.
15. Ask for three replies. This is the first real one, and costs a cent or so:
    ```bash
    curl -i -H "Origin: $ORIGIN" -H 'Content-Type: application/json' $API/v1/replies -d '{
      "v":1, "lang":"en", "replyLang":"en", "vibe":"usual", "care":[],
      "incoming":{"text":"how did the exam go?? tell me everything"}
    }'
    ```
    **You see:** `200` and three options. A `502`: see [When it says no](#when-it-says-no).
16. Tell the app where the backend is. On GitHub: **Settings → Secrets and variables → Actions → Variables → New repository variable**,
    name `VITE_RUMU_API`, value your address without a slash at the end. It is an address, not a secret. **You see:** it in the list.
17. Build the app again: **Actions → deploy → Run workflow**, with the branch `main`. **You see:** a green run after a few minutes. If it is red and
    speaks of Pages, switch that on once: **Settings → Pages → Source: GitHub Actions**, and run it again.
18. Open the app, reload it once, go to **Reply** and paste a message. **You see:** what would be sent, and after you agree, three drafts.
19. Keep what you changed in `wrangler.toml`, or the next `git pull` will stumble over it: from the folder `rumu`,
    `git add backend/wrangler.toml && git commit -m "Backend: prices and budget" && git push`. There is no secret in that file. **You see:** `git status` says "nothing to commit".
20. Look at your log for a minute while you use it: `npx wrangler@4.176.2 tail`. **You see:** one line per request with
    numbers and fixed words, `"code":"ok"`, and no text from any message. If you ever see text there, switch it off and tell us.
21. Go through [Verify on the first deploy](#verify-on-the-first-deploy) in the next days.

### When it says no

`npx wrangler@4.176.2 tail` shows the Worker's log lines while you repeat the request. The answer to the caller never says what is
missing; the log does.

| In the log | It means |
| --- | --- |
| `"settings":["ANTHROPIC_API_KEY"]` | These settings are missing or cannot be read (names only, never a value). Steps 6, 7, 12 |
| `"settings":["CLIENT_DAILY_USD"]` or `["DAILY_BUDGET_USD"]` | The limit is smaller than the longest answer of a job costs at your prices, so that job is not offered. Raise it, or lower the job's `…_MAX_OUTPUT_TOKENS` |
| `"upstream_status":401` | The key is wrong or was deleted: step 12 again |
| `"upstream_status":404` | The provider does not know the name in `MODEL` |
| `"upstream_status":400` | The provider did not accept the request: first point of [Verify on the first deploy](#verify-on-the-first-deploy) |
| `"upstream_status":200` with `"code":"upstream_failed"` | The model did not finish. Look at `output_tokens`: near the limit, raise `…_MAX_OUTPUT_TOKENS` or set `…_EFFORT = "low"` |
| `"upstream_status":0` | No answer in time |
| `"code":"origin_not_allowed"` | The page that asked is not in `ALLOWED_ORIGINS`: scheme and host, exactly, no slash at the end |

`ALLOWED_ORIGINS` holds the web app's origin, which for `https://knowyouareloved.github.io/rumu/` is
`https://knowyouareloved.github.io`, and `capacitor://localhost`, which is the iOS app. Pages of your other projects on `github.io` share
the first one and could call the backend too; any app made with Capacitor shares the second. Neither is a lock, only a filter for other web sites.

**Later changes.** Edit `wrangler.toml` and run `npm run deploy`. Values edited in Cloudflare's
dashboard are overwritten by the next deploy. To replace the key, repeat steps 11 and 12, then delete
the old key in the provider's console.

## Turning it off

From fastest to most thorough:

- **Pause:** set `NARRATIVE`, `REPLIES` or `SCREENSHOT` to `"off"` in `wrangler.toml` and `npm run deploy`.
  Any word but "on" is off. The health check says which are left, and the app offers only those;
  with all three off it fails. Everything that runs on the device goes on working.
- **Cut the money:** disable the API key in the provider's console. This works even if you cannot
  reach Cloudflare. The app shows `upstream_failed`.
- **Remove the feature:** delete the `VITE_RUMU_API` variable on GitHub and run the `deploy` workflow.
  The app then contains no address to send anything to.
- **Remove the backend:** `npx wrangler@4.176.2 delete` deletes the Worker with its ledger and secret.

## Verify on the first deploy

This was built without access to Cloudflare's service or to the provider. What each statement
rests on:

| Checked how | What |
| --- | --- |
| Tests in Node, with hand-written fakes of the bindings (`npm test -w backend`) | All routes, codes, limits, the ledger's arithmetic and locking, the privacy test |
| By hand, in Cloudflare's own runtime on a Linux machine (`wrangler dev`, workerd) with a pretend provider | The bundle builds; health, preflight, all three routes, a picture of exactly 1 MiB, the iOS app's origin, 403, 400, 413, 429; 200 requests at once keep to the budget; the Durable Object binding and its storage; no request text in the stored files |
| By reading the type definitions of `@anthropic-ai/sdk` 1.25.0 | The provider's address, version header, model name, the shape of the request (with a picture, a schema and an effort) and of the answer |
| **Not at all** | Everything in the list below |

To check on the first deploy, with where to look:

1. **The provider accepts the request**, on each of the three routes. `output_config.format` with `type: "json_schema"`, the
   schema subset (`src/schema.ts`), `anthropic-version: 2026-10-21`. A 400 in `upstream_status` points here.
   Look at: platform.claude.com/docs, "Structured outputs" and "Versioning"; code: `buildModelCall`.
2. **The model name** `claude-sonnet-5-6` is offered to your account, and its price. Look at: the
   provider's models and pricing pages.
3. **Length and time.** Whether 12,000 output tokens for a narrative and 4,000 for replies and screenshots are enough: some models think before they write, and
   those tokens count. If log lines show `upstream_failed` with `upstream_status` 200 and
   `output_tokens` near the limit, raise that job's `…_MAX_OUTPUT_TOKENS` (the worst case rises with it) or set its `…_EFFORT` to `"low"`. Whether 120 s
   and 60 s are enough: look at `duration_ms`.
4. **The bill.** Compare `cost_micro_usd` of a few log lines with the provider's usage page. For screenshots also `input_tokens` with
   `image_pixels`: one token for 750 pixels is from memory, and one for 500 is what is set aside.
5. **The logs.** In Cloudflare's dashboard, Workers → rumu-backend → Logs: only our own lines should
   be there, no addresses, no headers (`invocation_logs = false`).
6. **Midnight.** That the ledger's alarm really empties it at the end of the UTC day. The dashboard
   shows the Durable Object's stored data.
7. **Closing the page early.** The Worker asks to finish the call (`waitUntil`); Cloudflare limits for how
   long. If it is cut off, the worst case stays counted for that day.
8. **Your Cloudflare plan** covers Durable Objects with SQLite storage and the CPU time used. A screenshot is the largest job: up to
   1.4 MB of JSON to read, check and write once more.
   Look at: developers.cloudflare.com, "Durable Objects: Pricing" and "Workers: Limits".

## Developing

```bash
npm test -w backend            # no network, no account
npm run typecheck -w backend
npm run dev -w backend         # the dev server on http://127.0.0.1:8787, with fake models
```

`backend/dev-server.mjs` answers the same routes without a key. Its fake models build a true answer
from the request (the fake reader, which cannot see, always returns the same short conversation), and
can be told to be wrong, slow or absent:

```bash
node backend/dev-server.mjs --port 8787 --mode wrong-number
curl "http://127.0.0.1:8787/v1/narrative?mode=rate_limited" -H 'Content-Type: application/json' -d @request.json
```

Choose a mode with `--mode`, for one request with `?mode=` or the header `x-rumu-mode`, or from a test
with `setMode`. A mode that belongs to another route leaves the answer true. `ok` is a true answer everywhere.

The narrative:

| Mode | What comes back | Refused by the checker as |
| --- | --- | --- |
| `wrong-number` | One number, in claim and sentence, that was not sent | `stat-wrong` |
| `invented-quote` | A quote nobody wrote | `quote-not-found` |
| `swapped-speaker` | A real quote given to the other person, in claim and sentence | `quote-wrong-speaker` |
| `wrong-person-stat` | Real numbers given to the other person, in claim and sentence | `stat-wrong-person` |
| `unclaimed-number` | A number in a sentence without a claim | `unclaimed-number` |
| `no-claim` | A paragraph that rests on nothing | `no-claim` |
| `all-wrong` | Every claim points nowhere | `stat-missing`; nothing is left |
| `joke-in-safety` | An emoji and an exclamation mark in the safety section | `forbidden` |
| `wrong-shape` | JSON that is not a narrative in places | `shape` |
| `wrong-language` | Another language than the one asked for | `shape`; nothing is left |
| `swapped-person-prose` | Claims right, but the sentences name the other person | **nothing, by design** (see below) |

Replies (each fault spoils the option in the middle and leaves two good ones, unless it says otherwise):

| Mode | What comes back | Refused by the checker as |
| --- | --- | --- |
| `wrong-basis` | Rests on a moment that was not sent | `basis` |
| `invented-fact` | A wedding in Lisbon nobody mentioned | `invented` |
| `invented-number` | A time nobody mentioned | `number` |
| `wrong-language` | A reply in another language | `language` |
| `forbidden-tactic` | Guilt | `tactic` |
| `private` | An e-mail address | `private` |
| `promise` | A reason that promises an effect | `claim` |
| `off-style` | Nine sentences with emoji for somebody who writes one | `style`, when a style was sent |
| `too-similar` | Options two and three repeat the first | `duplicate`, twice |
| `all-rejected` | No option rests on anything | `basis`, three times; nothing is left |
| `wrong-shape` | JSON that is not a set of replies | `shape`; nothing is left |
| `model-stop` | No options: the model saw a no | nothing: it is a valid answer |

A screenshot:

| Mode | What comes back |
| --- | --- |
| `read-nothing` | No messages |
| `read-unsure` | Two messages, and nobody can tell whose |
| `read-es`, `read-ja` | The usual conversation in Spanish, in Japanese |
| `read-no` | A conversation that ends in a clear no |

Every route:

| Mode | What comes back |
| --- | --- |
| `malformed` | Status 200 with half of the JSON |
| `stall-body` | Status 200, half of the JSON, and then silence |
| `slow`, `drop`, `down` | An answer after `--slow-ms`; a closed connection; a failing health check too |
| `bad_request` and the other six error codes | That error |
| `rate_limited_day` | `rate_limited` with `scope: "day"` instead of `"hour"` |

**What the checker cannot see.** It verifies what each claim says, including whom it is about. It does
not read the prose. If a claim says "them" and its sentence says "you wrote", the paragraph is shown.
`swapped-person-prose` keeps that gap in view; the evaluation has a score that estimates how often a
narrator does it.

`parity.test.ts` sends the same requests to the dev server and to the
Worker and compares the answers, so what the app's tests see is what the Worker does.
`checker.test.ts` and `faults.test.ts` run the fake narrator through the core's `checkNarrative` on every
sample chat: the true narrative passes whole, and each fault is refused for its own reason. That says
the checker and the dev server agree; how often a real model passes is for the evaluation to measure
([eval/README.md](../eval/README.md), which has a second fake narrator of its own with the same mode names).
