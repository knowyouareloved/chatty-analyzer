# The backend

A small Cloudflare Worker that turns one [narrative request](ARCHITECTURE.md) into one
narrative (in the app's words, the written report). It exists for a single reason: the model provider's key cannot live in a web page.
It has no accounts, no database of chats and no memory of what it was asked.

Contents: [What it does](#what-it-does) · [Privacy](#privacy-and-how-each-promise-is-tested) ·
[Costs](#costs) · [Deploying it](#deploying-it) · [Turning it off](#turning-it-off) ·
[Verify on the first deploy](#verify-on-the-first-deploy) · [Developing](#developing)

## What it does

```
app (after the user agreed)                    Worker                          provider
   │  POST /v1/narrative ──► origin allowed? size? shape?
   │                         settings complete? (key, prices)
   │                         ledger: client under its limit? money left today?
   │                         set the worst case aside ─────► one call, 120 s at most
   │                         settle the real cost    ◄────── JSON, or a reason why not
   │  ◄── narrative, unchecked ──┘
   ▼
checkNarrative on the device: only what holds is shown
```

| Route | Answer |
| --- | --- |
| `POST /v1/narrative` | `{ v: 1, narrative, model, usage: { input_tokens, output_tokens } }` |
| `GET /v1/health` | `{ ok: true, v: 1, features: { narrative: true } }`, or 503 when nothing could be written (switched off, no key, no prices) |

Every refusal is `{ error: { code, message, retry_after_s? } }`:

| Code | HTTP | When |
| --- | --- | --- |
| `bad_request` | 400, also 404, 405, 415 | Not the agreed shape; unknown address, method or content type |
| `origin_not_allowed` | 403 | The page is not in `ALLOWED_ORIGINS`. Such a page gets no CORS header, so its script sees a network error, not this code |
| `too_large` | 413 | Over 128 KiB, 200 excerpts, 4,000 characters in one excerpt, or another limit in `src/validate.ts` |
| `refused` | 422 | The model declined to write about this chat |
| `rate_limited` | 429 | This client asked too often (`retry_after_s` says when to come back) |
| `upstream_failed` | 502, also 500, 503 | The provider failed, was busy, took too long or did not finish; or the backend is off or not set up |
| `budget_exhausted` | 503 | The daily spend cap is reached, no prices are set, or the ledger cannot be reached |

The code, in `backend/src/`:

| File | What |
| --- | --- |
| `worker.ts` | Routes, origins, one log line per request. The network, the clock and the log are passed in |
| `body.ts`, `validate.ts` | Size limit while reading; hand-written check of the shape. Extra fields are refused |
| `endpoints.ts`, `jobs.ts` | One entry per route: its address, size limit, check, prompt and schema |
| `ask.ts` | Ledger, model, bill, in that order. The only place that spends |
| `upstream.ts`, `schema.ts` | The provider's request and answer. The only place that knows them |
| `ledger.ts`, `client.ts`, `cost.ts` | The Durable Object: spend cap and rate limit |
| `config.ts`, `cors.ts`, `errors.ts`, `log.ts` | Settings, allowed origins, codes, the shape of a log line |

Decisions worth knowing:

- **The Worker does not check the claims.** The device does, against the stats it computed
  itself. A backend that vouched for the text would have to be trusted; this one need not be.
- **One call, no retries.** A retry could be paid for twice, and the person has a button.
- **One Durable Object instead of KV.** KV is eventually consistent: requests arriving together
  could each see money that only one of them can have. The object handles one at a time.
- **The model has no tools** and sees one request. Text in a chat that tries to give it orders
  can at worst spoil that chat's own narrative, and the device checks the result.

## Privacy, and how each promise is tested

| Promise | How it is kept | Test |
| --- | --- | --- |
| No request or answer content is stored | The only storage is the ledger: a date, a random salt, amounts of money, counters | `privacy.test.ts` puts a marker in every text a request can carry, ends the request in 17 different ways and searches everything that was written |
| No content is logged | One line per request, whose type holds only numbers and fixed words. Error texts from the provider are dropped unread; exceptions are logged as "unexpected" without their message | Same test, over every `console` method. It also fails if any other file uses `console` |
| Refusals do not repeat the request | Messages name the field ("excerpts[3].text"), never its value | Same test, and `validate.test.ts` |
| Your address is not kept | See below | `ledger.test.ts`, `privacy.test.ts` |
| Only the app's own site can ask | Exact match with `ALLOWED_ORIGINS`; no wildcard is accepted; no cookies or credentials | `cors.test.ts`, `worker.test.ts` |
| The text goes to one place | The provider's address is fixed in the code, and redirects are not followed | `upstream.test.ts` |

**What identifies a client.** Counting needs to tell clients apart, and the network address is
all there is. The Worker cuts it to a network (IPv4 whole, IPv6 to its first 64 bits) and the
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

**The daily cap** (`DAILY_BUDGET_USD`, default 1, all users together, UTC days):

1. Before a call, the most it can cost is set aside: `NARRATIVE_MAX_OUTPUT_TOKENS` at the output price,
   plus one input token for every two bytes sent at the input price. If that does not fit in
   what is left of today, the answer is `budget_exhausted` and nobody is called.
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

An example with made-up round prices, $2 in and $10 out: a narrative that reads 6,000 tokens and
writes 4,000 costs 6,000 × 2 + 4,000 × 10 = 52,000 millionths, about 5 cents. Before it, about
14 cents are set aside (12,000 × 10 for the output, the rest for some 18 KB of prompt and request). With a cap of
$1 that is up to 17 narratives a day, as long as 14 cents are still free when each starts. A cap
smaller than one worst case refuses everything.

**Per client**: `NARRATIVE_PER_HOUR` (5) and `NARRATIVE_PER_DAY` (15). Requests refused for their shape,
for the budget or by this limit are not counted; calls that fail at the provider are.

The cap is this Worker's own arithmetic. **Also set a monthly spend limit in the provider's
console**: it is the only limit that holds if the key leaks or a price here is wrong.

## Deploying it

For the owner; about half an hour the first time. Everything runs from the `backend/` folder.
Wrangler is Cloudflare's command-line tool. It is fetched by `npx` when needed and is not a
dependency, because it weighs some 330 MB that no test needs.

**1. Accounts.** A Cloudflare account (cloudflare.com), and one in the provider's console
(platform.claude.com) with some credit. In the provider's console set a **monthly spend limit**
first, then create an API key for this backend alone.

**2. Prices.** In `backend/wrangler.toml` set the two `PRICE_…` values from the provider's price
list for the model in `MODEL`, and `DAILY_BUDGET_USD` to what you accept losing on a bad day.
Check that `ALLOWED_ORIGINS` is the app's origin: scheme and host, no path, no slash at the end.
For `https://knowyouareloved.github.io/rumu/` that is `https://knowyouareloved.github.io`.
Pages of your other projects on `github.io` share that origin and could call the backend too.

**3. Log in and deploy.**

```bash
cd backend
npm run deploy:check                   # builds, uploads nothing
npx wrangler@4.176.2 login             # opens the browser
npm run deploy                         # prints the address: https://rumu-backend.<your-name>.workers.dev
```

**4. The key.** It is typed into wrangler's hidden prompt and kept encrypted by Cloudflare. Do not
put it in a file, a commit, a chat or a GitHub variable.

```bash
npx wrangler@4.176.2 secret put ANTHROPIC_API_KEY
```

**5. Test it with curl**, before the app knows about it. Put your address in `API`:

```bash
API=https://rumu-backend.<your-name>.workers.dev
ORIGIN=https://knowyouareloved.github.io

curl -i $API/v1/health
# 200 {"ok":true,"v":1}     503: a setting is missing (step 2 or 4)

curl -i -H 'Origin: https://example.org' $API/v1/health
# 403 origin_not_allowed

curl -i -H "Origin: $ORIGIN" -H 'Content-Type: application/json' $API/v1/narrative -d '{
  "v":1, "lang":"en", "names":{"you":"You","them":"Them"},
  "stats":{"who":{"A":"them","B":"you"},"totals":{"messages":1200,"text":{"A":700,"B":500}}},
  "excerpts":[{"id":"m1","iso":"2025-03-01T10:00:00","sender":"them","text":"good luck today, call me after","why":"recent"}]
}'
# 200 with a narrative. This one costs a few cents.
```

If the first one says 503, or the last one fails, `npx wrangler@4.176.2 tail` shows the Worker's
log lines while you repeat it. A line with `"settings":["ANTHROPIC_API_KEY"]` names the variables
that are missing or not usable (names only, never a value); the answer to the caller never says.
`upstream_status` is the provider's own status: 400 means that it did not accept the request (see
[Verify on the first deploy](#verify-on-the-first-deploy)), 401 a wrong key, 404 a wrong model name.

**6. Connect the app.** The app learns the address when it is built, from `VITE_RUMU_API` (no
slash at the end), and allows exactly that origin in its content security policy. On GitHub:
Settings → Secrets and variables → Actions → Variables → New repository variable, name
`VITE_RUMU_API`, value your address. Then run the `deploy` workflow again. It is an address, not a
secret. Locally: `VITE_RUMU_API=https://… npm run build -w app`.

**Later changes.** Edit `wrangler.toml` and run `npm run deploy`. Values edited in Cloudflare's
dashboard are overwritten by the next deploy. To replace the key, repeat step 4, then delete
the old key in the provider's console.

## Turning it off

From fastest to most thorough:

- **Pause:** set `NARRATIVE = "off"` in `wrangler.toml` and `npm run deploy`. The health check then
  fails and the app says that the narrative is unavailable. Everything else in the app works.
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
| By hand, once, in Cloudflare's own runtime on a Linux machine (`wrangler dev`, workerd) with a pretend provider | The bundle builds; health, preflight, a narrative, 403, 400, 413, and 429 on the sixth request; the Durable Object binding and its storage; no request text in the stored files |
| By reading the type definitions of `@anthropic-ai/sdk` 1.24.0 | The provider's address, headers, request and answer |
| **Not at all** | Everything in the list below |

To check on the first deploy, with where to look:

1. **The provider accepts the request.** `output_config.format` with `type: "json_schema"`, the
   schema subset (`src/schema.ts`), `anthropic-version: 2026-10-21`. A 400 in `upstream_status` points here.
   Look at: platform.claude.com/docs, "Structured outputs" and "Versioning"; code: `buildModelCall`.
2. **The model name** `claude-sonnet-5-6` is offered to your account, and its price. Look at: the
   provider's models and pricing pages.
3. **Length and time.** Whether 12,000 output tokens are enough: some models think before they write, and
   those tokens count. If log lines show `upstream_failed` with `upstream_status` 200 and
   `output_tokens` near the limit, raise `NARRATIVE_MAX_OUTPUT_TOKENS` (the worst case rises with it). Whether 120 s
   is enough: look at `duration_ms`.
4. **The bill.** Compare `cost_micro_usd` of a few log lines with the provider's usage page.
5. **The logs.** In Cloudflare's dashboard, Workers → rumu-backend → Logs: only our own lines should
   be there, no addresses, no headers (`invocation_logs = false`).
6. **Midnight.** That the ledger's alarm really empties it at the end of the UTC day. The dashboard
   shows the Durable Object's stored data.
7. **Closing the page early.** The Worker asks to finish the call (`waitUntil`); Cloudflare limits for how
   long. If it is cut off, the worst case stays counted for that day.
8. **Your Cloudflare plan** covers Durable Objects with SQLite storage and the CPU time used.
   Look at: developers.cloudflare.com, "Durable Objects: Pricing" and "Workers: Limits".

## Developing

```bash
npm test -w backend            # no network, no account
npm run typecheck -w backend
npm run dev -w backend         # the dev server on http://127.0.0.1:8787, with a fake narrator
```

`backend/dev-server.mjs` answers the same routes without a key. Its narrator builds a true
narrative from the request, and can be told to be wrong, slow or absent:

```bash
node backend/dev-server.mjs --port 8787 --mode wrong-number
curl "http://127.0.0.1:8787/v1/narrative?mode=rate_limited" -H 'Content-Type: application/json' -d @request.json
```

Choose a mode with `--mode`, for one request with `?mode=` or the header `x-rumu-mode`, or from a test
with `setMode`:

| Mode | What comes back | Refused by the checker as |
| --- | --- | --- |
| `ok` | A true narrative | nothing |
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
| `malformed` | Status 200 with half of the JSON | does not get that far |
| `slow`, `drop`, `down` | An answer after `--slow-ms`; a closed connection; a failing health check too | |
| `bad_request` and the other six error codes | That error | |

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
