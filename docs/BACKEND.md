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
