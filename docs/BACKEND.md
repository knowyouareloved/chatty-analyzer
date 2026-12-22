# The backend

A small Cloudflare Worker that turns one [narrative request](ARCHITECTURE.md) into one
narrative. It exists for a single reason: the model provider's key cannot live in a web page.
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
| `GET /v1/health` | `{ ok: true, v: 1 }`, or 503 when no narrative could be written (switched off, no key, no prices) |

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
| `narrate.ts` | Ledger, model, bill, in that order |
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

## Costs

Two settings hold the bill, and both fail closed.

**The daily cap** (`DAILY_BUDGET_USD`, default 1, all users together, UTC days):

1. Before a call, the most it can cost is set aside: `MAX_OUTPUT_TOKENS` at the output price,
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
14 cents are set aside (12,000 × 10 for the output, the rest for some 17 KB of input). With a cap of
$1 that is up to 16 or 17 narratives a day, as long as 14 cents are still free when each starts. A cap
smaller than one worst case refuses everything.

**Per client**: `CLIENT_PER_HOUR` (5) and `CLIENT_PER_DAY` (15). Requests refused for their shape,
for the budget or by this limit are not counted; calls that fail at the provider are.

The cap is this Worker's own arithmetic. **Also set a monthly spend limit in the provider's
console**: it is the only limit that holds if the key leaks or a price here is wrong.
