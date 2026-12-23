# Free and paid: a design, not a plan

A document only. There is no payment code in this repository, no price anywhere in the app, and
nothing in the interface hints at a paid version. This is what the owner would decide from. No market
numbers are quoted, because none were measured: where a decision needs one, the question is listed at the end.

## 1. What costs money, and what does not

| Part | Runs on | Cost to the owner per use |
| --- | --- | --- |
| Import, overview, full report, safety card | the person's device | none |
| Stop coach, counts, earlier moments, checking of drafts | the person's device | none |
| History, a copy of the data, deletion | the person's device | none |
| Written report | the writing service | one model call, the largest |
| Three drafts, each "try again" | the writing service | one model call |
| Reading a screenshot | the writing service | one model call with a picture |
| Hosting the pages and the Worker, developer accounts | fixed | independent of use |

What one call costs is measured from real request sizes in [BACKEND.md](BACKEND.md) (the cost model,
with prices as inputs). That is the only number this design needs: **the paid part should be the part that costs.**

## 2. What is never for sale

Decided before anything else, because a price changes what a product is tempted to do.

1. **Safety.** The safety card, the crisis text, the stop coach. Free, complete, always.
2. **Control over one's data.** Deleting, exporting, seeing exactly what is sent, taking an agreement back.
3. **Everything the device can do alone.** It costs nothing to run, and the promise "read on your device" should not have a price tag on it.
4. **A way past a stop.** No tier unlocks a draft where the coach says stop. Nor does any tier relax the checks.
5. **The other person.** No ads, no selling of data, no "see how they feel about you", in any tier.

## 3. The proposal

| | Free | Paid |
| --- | --- | --- |
| Everything in section 2 of this page | all | all |
| Chats stored, size, sources | no limit | no limit |
| Drafts | a daily number that covers an ordinary conversation | a higher daily number |
| Written report | a small number a month | more |
| Screenshots | counted with the drafts | counted with the drafts |
| Quality of the drafts, order, checks | the same | the same |

One paid level. The same model and the same checks in both: a weaker free version would give the
people who need judgement most the worst of it.

**Why a daily number and not "credits".** Credits make a person ration a conversation and buy in a weak moment.
A daily number resets by itself, and by tomorrow the message is often easier to answer anyway.

**Why not weekly.** Weekly subscriptions with a free trial are common among apps that write replies (an
impression from looking at store pages, not a count) and are easy to forget. `docs/PRODUCT.md` section 5 already rules out
weekly traps. Two honest shapes remain:

- **A. Yearly or monthly subscription.** Fits a cost that recurs with use. Needs reminders before renewal and a way to cancel that is one tap from Settings.
- **B. Packs that do not expire.** ("50 drafts".) Fits people who need help for one difficult month and
  then not at all, which may be most people in a talking stage. No renewal, nothing to forget. It looks like credits, so it must
  never be sold inside a conversation: only from Settings.

**Recommendation: start free with the daily limits that already exist, and do not sell anything until the questions below have answers.** If the
owner must choose today, B over A: it matches how the need comes and goes, and it cannot trap anybody.

## 4. How it would be offered

- Only in Settings, and in one line where a limit is reached: "That is all for today." plus when it starts again. A price
  may stand under that line; it may not replace it.
- Never next to a safety card, a stop, or a message that hurts. Never during a wait. Never as a countdown.
- The price and what it includes on one screen, in the person's language and currency, before any sign-in.
- Cancelling and a refund link as easy to find as buying.

Copy for this does not exist in `docs/PRODUCT.md` on purpose: unused words turn into hints.

## 5. What it would need that does not exist

Named so that nobody mistakes this for a small change:

1. **Knowing who paid without an account.** RUMU promises "no account". In the App Store the purchase belongs to the Apple
   account and can be proven to a server with a signed receipt, without a name or an address (verify in Apple's StoreKit documentation:
   `Transaction`, app account token). On the web there is no such thing, so the web version would stay free with the shared limits.
2. **Limits per purchase and not per network address.** Today the Worker counts by address. That is too coarse to sell.
   It would need to store a purchase identifier with a count: the first thing the backend would ever keep, so the privacy policy and
   the privacy label would both change.
3. **Digital goods in an iOS app must use Apple's in-app purchase**, with Apple's share of the price (verify the current rules and
   rates in the App Review Guidelines, section 3.1, and for the EU and Japan separately).
4. **Taxes and a seller.** Whoever sells is a trader, with a public address in the EU store (verify: Digital Services Act trader status in App Store Connect).
   For a student that is a real decision, not a form.

## 6. The arithmetic, with the prices left open

With `c` the cost of one draft request, `r` of one written report, `d` and `w` how many of each a paying person uses a month, `p` the price a month and
`s` the store's share:

> a paying person covers themselves when `p × (1 − s) > c × d + r × w`,
> and `f` free people for each paying one when `p × (1 − s) > (c × d + r × w) + f × (cost of one free person)`.

Run `npm run cost -w backend` with the provider's current prices for `c` and `r`. The free limits are then the lever: they
decide `f`, and the daily budget caps the worst case whatever happens.

## 7. Open questions for the owner

1. Is this meant to earn money, or to be a portfolio piece that costs less than a fixed amount a month? The second needs no paid tier, only the daily cap it already has.
2. What monthly loss is acceptable while it is free? That number, divided by the days in a month, is the daily budget to set; divided again by the measured cost per request, it is how many requests a day it buys.
3. How many drafts does an ordinary conversation take? Nobody has measured it. RUMU has no analytics and should not gain any for this: ask ten people who agree to count.
4. Would people here (Madrid, Tokyo) pay at all, and once or monthly? Ask before building. A price page in a mockup, shown to twenty people, costs an afternoon.
5. Is he willing to be a registered seller with a public address?
6. What happens to people who paid if the service ends? An answer belongs in the terms before the first sale.
