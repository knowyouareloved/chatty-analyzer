# RUMU design system

Plain CSS, no kit, no web fonts, nothing loaded from another host.

| File | What it is |
| --- | --- |
| `design/tokens.css` | Custom properties: colour (light and dark), type, space, shape, elevation, motion, focus |
| `design/base.css` | Element resets and the section-1 component classes |
| `design/brand/` | Wordmark and app icon, drawn by hand in SVG; PNG renders of the icon |
| `design/mockups/` | Static HTML of every section-1 screen, built only from the two CSS files |
| `design/tools/contrast.mjs` | `node design/tools/contrast.mjs` measures every pair below and fails under the minimum |

Load order in the app: `tokens.css`, then `base.css`, then anything of the app's own.

## 1. The idea: one pen

Every "rizz" app in the store shouts: neon gradients, flames, slot-machine scores. RUMU is the
quiet one you would trust with a real conversation, closer to a camera or a notes app.

The one ownable idea is **the pen stroke**: a single line of even weight with round ends.

- Lower-case **rumu** is four letters made of one shape, the arch (`r` is half of one, `u` is
  one upside down, `m` is two). The wordmark is drawn as arches with one pen.
- The icon is **two arches clasped**: an `n` in indigo and a `u` in persimmon, each passing
  through the other. Two people, a message and its reply.
- The same pen draws the rest: chart bars have round tops, progress is a stroke being drawn,
  icons are 2 px lines, the selected tab is underlined by a short stroke.

Two colours carry meaning and never swap: **indigo (藍, ai) is you**, **persimmon (柿, kaki) is
them**. Everything else is warm paper and ink. In Japanese the name reads ルム, one long vowel
away from ルーム, "room": a private room for one conversation.

Rules that keep it calm:

1. One accent (indigo). Persimmon appears only as "them" in charts and legends.
2. No gradients, no glows, no emoji in interface copy, no scores out of 100, no confetti.
3. Numbers are the heroes: big, tabular, with a plain-words label underneath.
4. Flat. A card is a surface with a hairline. Only sheets and dialogs cast a shadow.
5. Nothing moves unless the user did something, and nothing moves at all under reduced motion.

## 2. Colour

Components use the **semantic** names only. The raw palette (`--paper-*`, `--ink-*`, `--ai-*`,
`--kaki-*`, `--ochre-*`, `--moss-*`, `--rust-*`) exists so the semantic layer has something to
point at; a component that names a raw colour is a bug.

| Token | Use | Light | Dark |
| --- | --- | --- | --- |
| `--bg` | the page | `#f6f3ec` | `#151412` |
| `--surface` | cards, fields, list groups | `#fffdf8` | `#1e1d1a` |
| `--surface-sunk` | wells, progress track, pressed row | `#ece8de` | `#0f0e0d` |
| `--surface-raised` | sheets and dialogs | `#fffdf8` | `#292724` |
| `--line` | hairlines and card edges (decorative) | `#dcd6c8` | `#3a3833` |
| `--line-strong` | field and control edges | `#8a8475` | `#7d786c` |
| `--text` | all body text and headings | `#151412` | `#efebe2` |
| `--text-muted` | secondary text, captions, axis labels | `#5c5850` | `#a9a396` |
| `--accent` / `--accent-hover` | primary button, selected, progress | `#2f3f96` / `#24327a` | `#aab5f3` / `#c5ccf7` |
| `--text-on-accent` | label on an accent fill | `#fffdf8` | `#151412` |
| `--accent-text` | links, accent-coloured text | `#2f3f96` | `#aab5f3` |
| `--accent-soft` | selected row, quiet hover | `#e4e7f5` | `#1d2242` |
| `--focus` | focus ring | `#2f3f96` | `#aab5f3` |
| `--warn-surface` / `--warn-line` / `--warn-text` | the safety card, nothing else | `#f4ead0` / `#9a7208` / `#5f4500` | `#2b2412` / `#9a7208` / `#e6c570` |
| `--good` / `--good-surface` | a good sign, with a word | `#2a6642` / `#e0eee3` | `#8bcaa0` / `#172a1e` |
| `--bad` / `--bad-surface` | errors, destructive actions | `#a12f28` / `#f8e3df` | `#f29a90` / `#351a17` |
| `--person-a` / `--person-a-text` | you: chart marks / labels | `#24327a` / `#24327a` | `#c5ccf7` / `#aab5f3` |
| `--person-b` / `--person-b-text` | them: chart marks / labels | `#d9682a` / `#a3410f` | `#c4521c` / `#f0935c` |
| `--chart-grid` / `--chart-axis` | gridlines / axis text | `#dcd6c8` / `#5c5850` | `#3a3833` / `#a9a396` |

Theme follows the system. `data-theme="light"` or `data-theme="dark"` on `<html>` forces one
(for a settings switch later; section 1 just follows the system).

### Measured contrast

WCAG 2 ratios from `design/tools/contrast.mjs`. Text pairs must reach 4.5:1, edges and marks 3:1.

| Foreground on background | What | Light | Dark |
| --- | --- | ---: | ---: |
| `--text` on `--bg` | body text on the page | 16.61 | 15.47 |
| `--text` on `--surface` | body text on a card | 18.11 | 14.17 |
| `--text` on `--surface-sunk` | body text in a well | 15.05 | 16.21 |
| `--text` on `--accent-soft` | text on a selected row | 14.95 | 12.98 |
| `--text-muted` on `--bg` | muted text on the page | 6.39 | 7.33 |
| `--text-muted` on `--surface` | muted text on a card | 6.96 | 6.72 |
| `--text-muted` on `--surface-sunk` | muted text in a well | 5.79 | 7.68 |
| `--text-on-accent` on `--accent` | primary button label | 9.09 | 9.30 |
| `--text-on-accent` on `--accent-hover` | the same, hovered | 11.40 | 11.71 |
| `--accent-text` on `--bg` | link on the page | 8.34 | 9.30 |
| `--accent-text` on `--surface` | link on a card | 9.09 | 8.52 |
| `--accent-text` on `--accent-soft` | accent text on a selected row | 7.50 | 7.81 |
| `--text` on `--warn-surface` | safety card body | 15.36 | 12.94 |
| `--warn-text` on `--warn-surface` | safety card label | 7.50 | 9.23 |
| `--good` on `--surface` | good text on a card | 6.71 | 8.87 |
| `--good` on `--good-surface` | good text on its tint | 5.69 | 7.97 |
| `--bad` on `--surface` | error text on a card | 7.00 | 7.87 |
| `--bad` on `--bg` | error text on the page | 6.42 | 8.59 |
| `--bad` on `--bad-surface` | error text on its tint | 5.77 | 7.47 |
| `--text` on `--good-surface` | body text on good tint | 15.35 | 12.73 |
| `--text` on `--bad-surface` | body text on bad tint | 14.94 | 13.46 |
| `--person-a-text` on `--surface` | "you" label on a card | 11.40 | 8.52 |
| `--person-b-text` on `--surface` | "them" label on a card | 6.22 | 7.25 |
| `--person-a-text` on `--bg` | "you" label on the page | 10.46 | 9.30 |
| `--person-b-text` on `--bg` | "them" label on the page | 5.71 | 7.92 |
| `--chart-axis` on `--surface` | chart axis labels | 6.96 | 6.72 |
| `--person-a` on `--surface` | "you" mark (min 3) | 11.40 | 10.72 |
| `--person-b` on `--surface` | "them" mark (min 3) | 3.46 | 3.67 |
| `--line-strong` on `--surface` | field edge (min 3) | 3.66 | 3.83 |
| `--line-strong` on `--bg` | field edge on the page (min 3) | 3.36 | 4.19 |
| `--focus` on `--bg` | focus ring (min 3) | 8.34 | 9.30 |
| `--focus` on `--surface` | focus ring on a card (min 3) | 9.09 | 8.52 |
| `--warn-line` on `--warn-surface` | safety card edge (min 3) | 3.66 | 3.51 |
| `--accent` on `--surface-sunk` | progress fill on its track (min 3) | 7.55 | 9.75 |
| `--accent-text` on `--surface-sunk` | link in a banner or well | 7.55 | 9.75 |
| `--person-a-text` on `--surface-sunk` | "you" name and stroke by a quote in a well | 9.47 | 9.75 |
| `--person-b-text` on `--surface-sunk` | "them" name and stroke by a quote in a well | 5.17 | 8.30 |

`--line` is decorative (it separates things that are already separated by space) and is not
held to 3:1. Anything that must be seen to be used takes `--line-strong`.

### You and them, for colour-blind readers

Indigo and persimmon sit on opposite sides of the blue/orange axis, which all three common
kinds of colour-blindness keep, and they also differ in lightness, so the pair survives in
greyscale. Luminance contrast between `--person-a` and `--person-b`, simulated (Machado et al.
2009, full severity):

| | Normal | Protanopia | Deuteranopia | Tritanopia |
| --- | ---: | ---: | ---: | ---: |
| Light | 3.29 | 2.45 | 3.77 | 3.06 |
| Dark | 2.92 | 3.79 | 2.53 | 2.97 |

The script fails under 2:1. Colour is still never the only signal: every chart has a legend
with names, "you" is always drawn first (bottom of a stack, left of a pair), and the stat tiles
print the numbers.

## 3. Type

System fonts only. Three stacks:

- `--font-sans`: the platform's interface font for Latin, then Japanese fallbacks.
- `--font-ja`: used when the text is `:lang(ja)`. Japanese fonts come first so kana and kanji
  never fall back to a Chinese glyph set, then the system font for Latin and digits.
- `--font-mono`: dates, counters and file names only (the "frame counter" voice).

| Token | Size / line | Use |
| --- | --- | --- |
| `--text-xs` | 12 / 16 | captions, axis labels |
| `--text-sm` | 14 / 20 | secondary text, meta |
| `--text-md` | 16 / 24 | body. Body text is never smaller |
| `--text-lg` | 18 / 26 | lead paragraph, row titles |
| `--text-xl` | 22 / 28 | card and section headings |
| `--text-2xl` | 28 / 34 | screen headings |
| `--text-3xl` | 36 / 40 | first-run headline |
| `--text-stat` | 40 / 44 | the big number in a stat tile |

Weights: `--weight-regular` 400, `--weight-strong` 600, `--weight-heavy` 700 (big numbers
only). 500 is not used: several Japanese system fonts have no medium weight.

Japanese rules (applied by `base.css` under `:lang(ja)`, so set `lang` on `<html>`):

- Line height 1.8 for body and 1.4 for headings (`--leading-ja-body`, `--leading-ja-heading`).
- No negative tracking, no uppercase labels, no italics.
- `line-break: strict` and `word-break: auto-phrase` so lines break between phrases where the
  browser supports it, and never before a small kana or a closing bracket.
- Headings are one size smaller than the Latin step: full-width glyphs look larger.
- Digits stay in the Latin system font with `font-variant-numeric: tabular-nums`.

Numbers anywhere in a table, tile or chart use tabular figures so columns do not jitter.

## 4. Space, size, shape

A 4 px grid: `--space-1` (4) to `--space-16` (64). The page gutter is `--gutter` (20 px) and
content sits in one column of at most `--page-max` (34 rem), centred on wider screens; only
the overview widens to `--page-max-wide` (64 rem) and goes two-column.

- `--tap` (44 px) is the smallest target. Buttons, rows, tabs and segmented options all meet it.
- `--safe-top/right/bottom/left` wrap `env(safe-area-inset-*)`. The app header pads the top
  inset, the bottom navigation pads the bottom inset. Needs `viewport-fit=cover` in the
  viewport meta tag.
- Radii: `--radius-xs` 4 (chart bars), `-sm` 8 (fields), `-md` 12 (buttons, rows), `-lg` 16
  (cards), `-xl` 24 (sheet top corners), `-full` (pills, progress).
- `--stroke` 1 px for hairlines, `--stroke-pen` 2 px for icons, chart lines and selected edges.

## 5. Elevation

`--shadow-0` none (cards), `--shadow-1` a pressable card in light, `--shadow-2` sheets and
dialogs. In the dark theme depth comes from `--surface-raised` being lighter, not from shadow.
Layers: `--z-nav` 10, `--z-sheet` 20, `--z-banner` 30.

## 6. Motion and focus

| Token | Value | Use |
| --- | --- | --- |
| `--dur-fast` | 120 ms | press, hover, colour |
| `--dur-base` | 200 ms | segmented thumb, banner |
| `--dur-slow` | 360 ms | sheet, the pen drawing a chart |
| `--ease-out` | `cubic-bezier(0.2, 0.7, 0.2, 1)` | things arriving |
| `--ease-in-out` | `cubic-bezier(0.5, 0, 0.2, 1)` | things moving between two places |

Under `prefers-reduced-motion: reduce` all three durations collapse to 0.01 ms, so every
transition written with the tokens is already safe. Do not write a raw duration.

Focus: `outline: var(--focus-ring); outline-offset: var(--focus-offset)` on `:focus-visible`,
for every interactive element, in both themes. Never remove an outline without replacing it.

## 7. Components (`design/base.css`)

Class names are flat BEM. The markup for each is in the comment above its block in
`base.css`, and `design/mockups/` shows every one in use. States listed are all styled.

| Component | Classes | States | Rules |
| --- | --- | --- | --- |
| Layout | `.app`, `.app--with-nav`, `.topbar`, `.page`, `.page--wide` + `.cols`, `.page__footer`, `.stack` (`--gap`), `.cluster`, `.section-head`, `.page-head` | | One column, max 34 rem. Only the overview uses `.page--wide`. Step screens put their action in `.page__footer`, which pads the bottom safe area. |
| Button | `.btn`, `--primary`, `--quiet`, `--danger`, `--block`, `--small`; `.icon-btn` | hover, active, focus-visible, disabled / `aria-disabled`, `aria-busy` | One primary per screen (none on the consent screen). Danger only in a confirm dialog or the settings danger row. Labels are verbs. An icon button needs `aria-label`. |
| Card | `.card`, `--sunk`, `--warn`; `.card__label`, `.card__title`, `.card__actions`; `.facts`, `.facts--count` | | One idea per card. `--sunk` is the privacy promise. `--warn` is the safety card and nothing else. |
| List row | `.list`, `.row`, `.row--danger`; `.row__lead`, `__body`, `__title`, `__meta`, `__trail`; `.empty` | hover, active, focus-visible (when the row is an `a` or `button`) | Titles are one line and truncate; meta may wrap. A row that does nothing is a `div`, not a button. |
| Stat tile | `.stats`, `.stat`, `.stat--wide`; `.stat__value`, `__unit`, `__label`, `__split` (`--a`), `__legend` | | One number, one plain label. The number and its unit stay on one line: both stand in `.fit`, `--em` is their width in a wide font, and they shrink together in a narrower tile. The split stroke is decoration: the same shares are printed under it as text. |
| Progress | `.progress` (`--value`), `.progress--busy`; `.steps` with `data-state` | done, current, waiting | `role="progressbar"` with `aria-valuenow`. Busy stands still under reduced motion. |
| Segmented choice | `.seg`, `.seg__option` | checked, hover, focus-visible, disabled | 2 to 4 short options that all fit on one line at 390 px. Real radio inputs inside a `fieldset`. |
| Radio row | `.choice`, `.choice__body`, `__title`, `__meta` | checked, hover, focus-visible | For "which one is you". Selected is shown by edge, tint and the dot (not colour alone). |
| Checkbox | `.check` | checked, focus-visible | The native control with `accent-color`. |
| Bottom navigation | `.nav`, `.nav__item` | `aria-current="page"`, hover, focus-visible | 4 items: Overview, Reply, Chats, Settings. Current = pen stroke + colour + the icon. Becomes a left rail from 60 rem. |
| Dialog / sheet | `.dialog`, `.sheet`; `__title`, `__body`, `__actions`; `.scrim` | open | Native `<dialog>` with `showModal()`. In a destructive dialog the safe button comes first and takes focus. |
| Form field | `.field`; `.field__label`, `__input`, `__hint`, `__error`; `.picker`, `.picker__title`, `__meta` | hover, focus-visible, `aria-invalid`, disabled; picker `data-over` | Every input has a visible label. Errors replace the hint and use `role="alert"`. |
| Banner | `.banner`, `--good`, `--bad`; `.banner__title`, `__action` | | A sign and words. `role="status"` for good, `role="alert"` for bad. Says what happened and what to do. |
| Disclosure | `.disclosure`, `.disclosure__body` | open | Help most people will not need. Native `<details>`. |
| Charts | `.chart`, `.mark-a`, `.mark-b`, `.mark`, `.mark--peak`, `.line-a`, `.line-b`, `.grid`, `.axis`; `.legend`, `.legend__key`, `--b` | | See below. |
| Report screen | `.report` (+ `.report__wide`), `.fact`, `.figures`, `.notice`, `.pager` | hover, focus-visible | One card per section. `.fact` is the main fact as a sentence, above the chart. `.notice` links back to the safety card. |
| Ledger, ranked list | `.ledger`, `__row`, `__phrase`, `__only`, `__counts`, `__bars`, `__bar` (`--b`, `--v`); `.pair`, `.ranks` (`--emoji`), `.rank` | | See "Report charts". Entries are list items with their counts printed. |
| Message | `.msg` (`--them`), `__meta`, `__who`, `__text`, `__why`; `.mask`; `.raw` | | Words from the chat, as written: a stroke in the writer's colour, never a bubble. `.mask` wraps `[phone]`, `[email]`, `[link]`. `.raw` is the numbers as JSON and needs `tabindex="0"` so it can be scrolled from the keyboard. |
| Consent | `.choices`, `.choice--wrap`, `.answer` | as the radio row and button | `.answer` holds two plain `.btn`s of equal size: this is the one screen with no primary button. |
| Written report | `.prose`, `.prose__section`, `.para`, `.rests`, `.rests__body`, `.claim` (`__name`, `__value`) | open | Sections in the checker's order, safety first. `.rests` is a native `<details>` under each paragraph. |
| Reply: compose | `.tones` (holds four `.choice`), `.field__input--message`, `.links`, `.quiet-link` | checked, hover, focus-visible | Four tones in a 2 x 2 grid. A tile has no radio mark: selected shows as edge, tint and a pen stroke under the title. Quiet links are the ways round the main path (screenshot, no answer yet, add something). |
| Reply: stop coach | `.card` or `.card--warn`, `.advice`, `.quoted` | | A plain card with the `pause` icon. Only crisis, danger and under 18 use `.card--warn`, with the `notice` icon: someone saying no is not an alarm. One button, "Back to the message". |
| Reply: preview | `.part`, `.part__head`, `.part__list`, `.moment`, `.switch` | on, off (`data-off="true"`), disabled, focus-visible | One card per part of the request. Off keeps the title and the switch, dashes the edge and hides the content. The switch is a real checkbox with `role="switch"`; its words change with it. |
| Reply: drafts | `.draft`, `__text`, `__why`, `__actions`; `.toggle` | `aria-pressed` | Copy takes the whole row, the two voice buttons share the next. No draft looks better than another: same size, same style, no order numbers. |
| Screenshot | `.shot`, `.shot__cut--top`, `--bottom` (`--cut-top`, `--cut-bottom`, in percent); `.range` | | The cut parts are hatched, not dimmed, so it is clear that they are gone. Native range inputs. |
| Start | `.doors`, `.door`, `__title`, `__meta` | hover, focus-visible, `aria-disabled="true"` | Three large rows, each ending in a result. One that cannot open now is a `div` that says why, not a dead link. |
| Guide | `.guide` (an `<ol>`), `.seg` for the device | | The numbers are the list's own. The picker is on the same screen, under the last step. |
| History | `.row` with `.row__title--wrap`, `.select`, `.pressed-by` | | Two lines of the message, then date, name and tone. |
| Text helpers | `.display`, `.lead`, `.small`, `.muted`, `.label`, `.mono`, `.num`, `.nowrap`, `.you`, `.them`, `.visually-hidden` | | `.you` / `.them` colour a name the same as its chart mark. |

### The safety-first card

`.card--warn`, always the first thing on the overview, never dismissible. It is ochre, not
red, because it is information to take seriously and not an error; it has a ring-and-stroke
mark, a small label, a plain title, and one row per topic with its count and dates. No
animation, no emoji, no buttons in section 1. Do not reuse `--warn-*` for anything else, or it
stops meaning "read this first". The one exception is `.notice`, the line on each report screen that
links back to this card: it says the same thing.

### Charts

Both section-1 charts are stacked bars: **you at the bottom in indigo with a flat foot, them
on top in persimmon with a round top**, a 1.5 px gap between the two, three gridlines (zero,
half, top) with the top rounded up to a tidy number. Each chart has a title, a legend with the
two names, a one-sentence caption that states the main fact in words, and the same sentence as
the SVG's `<title>` so a screen reader gets it. `design/tools/build-mockups.mjs` has the
30-line drawing function the mockups use (`bar`, `niceMax`, `stacked`) as a starting point.

Draw at the size the chart is shown (set the `viewBox` width from the measured width) rather
than scaling one drawing up: in the 1280 px mockup the axis text grows with the chart, which
is tolerable in a mockup and not wanted in the app.

### Report charts

Reference drawings: `shares`, `paired`, `lines`, `stacked` in `design/tools/mockup-lib.mjs`; seen in
`design/mockups/report-*.html`. Rules that hold for all of them:

- **Colour.** You = `--person-a`, always first (bottom, left, top row). Them = `--person-b`. No third
  data colour. Grid `--chart-grid`, axis text `--chart-axis` at 11 px. Each pair also differs by
  position, line style or printed number, never by colour alone.
- **Frame.** Height 172 px at any width; margins 34 left, 2 right, 8 top, 22 bottom; three gridlines.
  Drawn at the measured width, smallest supported 240 px (a 320 px phone, less gutter and card).
- **Slot** means plot width divided by the number of months, days or hours. A 390 px phone has a plot
  of about 270 px: 18 px a slot for 15 months, 7.5 px for 3 years. Every chart below says what it
  does when slots get narrow. Nothing scrolls sideways and no month is dropped or merged in silence.
- **Month labels.** Every third month, then every sixth, then January only (as the year), whichever is the first to
  leave 28 px between labels.
- **No hover-only information.** There is no tooltip; exact values are in the table.
- **Description.** The SVG is `role="img"` with a `<title>` filled from the key named below: what kind
  of chart, of what, from when to when, who, and the main fact. Marks and axis text are
  `aria-hidden`. The caption under the chart gives the same fact to everyone.
- **Table.** `.chart-table` under the caption, one row per slot, columns named below, first column a
  `<th scope="row">`. Values are the raw numbers, not the rounded axis.
- **Too little data.** One rule, in `app/src/charts/thin.ts`, for the overview and the report alike.
  Fewer than 3 months with a text message: `report.thin.*` in place of every chart with a slot per
  month (messages, your share, who starts, warmth). Fewer than 50 text messages in the chat:
  `report.thin.*` in place of the hour, weekday and share charts. The card keeps its title; what can
  be said in words stays (the whole-chat sentences `share.fact`, `starts.fact`, `warmth.total`), and
  there is no table under a chart that is not drawn. Lists (ledger, words, emoji, longest messages)
  have no lower limit: they print their counts.
- **Motion.** None is needed. If bars grow in, once, `--dur-slow`, and not under reduced motion.

**Your share, month by month** (`share.month.*`). One bar per month, always full height: your share
from the bottom, theirs above, 1.5 px between. Axis 0%, 50%, 100%. The half line is the 50%
gridline, cut through the bars in `--surface` (`.half`), so it shows on both colours in both themes.
Bars 3 to 14 px. A month with no text messages is an empty slot, not 50/50. The first and last
months may be partial; the table shows how many messages stand behind each share if there is room
for a fourth column (`chart.col.total`). Narrow: bars shrink to 3 px, which fits 7 years at
390 px; beyond that the gap between bars goes to 0.
Description `share.month.alt`. Table: month, you, them (both in %).

**Who starts, month by month** (`starts.month.*`). Two bars per month side by side, you left, them
right, 1.5 px apart, 5 px between months, each 3 to 10 px with a round top. Side by side because the
question is which is taller. A zero has no bar. Narrow: under 12 px a slot, use the stacked bars of
"Messages per month" with the same data; the description says "bar chart" so it stays true, and the
caption already answers which one is larger more often. Description `starts.month.alt`. Table: month, you,
them, total. Above it, the whole-chat split uses the `.stat__split` stroke with both counts printed.

**Warmth over time** (`warmth.*`). Two lines, because the counts are small and the shape over time is
the point. You: solid, filled dots (`.line-a`, `.dot-a`). Them: dashed 5-5, ring dots (`.line-b`,
`.dot-b`); the legend keys repeat the line style (`.legend__key--line`). Straight segments, never
smoothed: a curve would invent months. Yours is drawn last, on top. Axis from 0, whole numbers only,
top at least 2. A month with messages but none of the phrases is a real 0; a month with no messages
at all breaks the line. Narrow: under 12 px a slot the dots go and the lines stay; one lone month
between two breaks keeps its dot. All zeros: no chart, `warmth.none.*`. The section always ends with
`warmth.counts` and `warmth.note`, which are part of the chart, not optional help. Description
`warmth.alt`. Table: month, you, them, total.

**Day of the week** (`rhythm.week.*`). Seven stacked bars, Monday first, 3 to 24 px wide, short `Intl`
day names under every bar (they fit at 240 px in all three languages). Counts text messages, like the
hour and month charts (`derived.weekdays`); `rhythm.week.explain` says so. If only totals per day are
known (numbers stored by section 1 that could not be counted again), draw one bar in `--text-muted`
(`.mark`) with no legend and no you/them columns, leave the names out of the description, and use
`rhythm.week.explain.all`, because those totals count every kind of message. Never split a total by the overall share. Description `rhythm.week.alt`.
Table: day, you, them, total.

**The phrase ledger** (`ledger.*`). HTML, not SVG: a `<ul class="ledger">`, one row per phrase.

- First line: the phrase, then your count, then theirs, in the two text colours and always in that
  order, at least 2.5 rem each and right-aligned so digits line up. Each count has a visually hidden
  name in front of it.
- Under it two strokes, 6 px high, 3 px apart, yours on top. Length is the count divided by the
  largest single count in the whole ledger (not in the row), so rows compare with each other;
  minimum 6 px for a count of 1. A zero has no stroke and prints 0. When one side is 0, `ledger.only.*`
  follows the phrase in small muted text.
- Sorted by the two counts together; ties keep the order of the lexicon. Eight rows, then a button with
  `aria-expanded`; expanding does not reorder and moves focus nowhere.
- Narrow: the phrase wraps; counts and strokes never do. Nothing is truncated.
- The strokes are decoration (`aria-hidden`): every number is printed, so the list is its own
  table and gets no second one. `ledger.alt` labels the list.

Most used words and emoji (`.ranks`) follow the same thinking without strokes: two ordered lists side
by side, count at the right. Emoji are followed by U+FE0F so a heart is drawn as an emoji.

What was considered and left out: a heat map of hour by weekday (needs a colour scale, unreadable at
240 px), a donut for the share (two numbers do not need a circle), a single "warmth score" (rule 2).

## 8. Brand (`design/brand/`)

| File | Use |
| --- | --- |
| `wordmark.svg` | The name, lower case, drawn as arches with a 21-unit round pen. Uses `currentColor`. Minimum height 16 px. |
| `icon.svg` | App icon and favicon: full-bleed paper square, indigo `n` and persimmon `u` clasped. The platform rounds the corners. |
| `icon-maskable.svg` | The same mark at 80 %, inside the maskable safe circle. |
| `icon-mono.svg` | One colour on transparent, the over-and-under kept as a cut gap. `currentColor`. |
| `png/icon-1024.png` | App Store and iOS app icon: opaque, square, no rounded corners |
| `splash-light.svg`, `splash-dark.svg`, `png/splash-<theme>@<n>x.png` | The launch screen: the mark alone, transparent, 128 points, centred on `--bg` (`#f6f3ec` / `#151412`). No words, no spinner. |
| `png/icon-180.png` | `apple-touch-icon` |
| `png/icon-192.png`, `png/icon-512.png` | manifest, `"purpose": "any"` |
| `png/icon-maskable-192.png`, `png/icon-maskable-512.png` | manifest, `"purpose": "maskable"` |

Re-render the PNGs with `node design/tools/render-icons.cjs` (headless browser, no image
library). Manifest colours: `theme_color` and `background_color` `#f6f3ec`; add a dark
`theme-color` meta of `#151412`.

Do: give the mark clear space of one stroke width on every side; use the wordmark in `--text`.
Do not: recolour the two arches, swap which one is in front, add a gradient or shadow, set the
name in capitals inside the interface (running text says "RUMU"; the wordmark is lower case).

`design/icons/` holds 24 interface icons drawn the same way: 24 px grid, 2 px round stroke,
no fills, `currentColor`. Inline them so they take the text colour. New icons follow the same
rules; if a meaning cannot be drawn in three or four strokes it probably wants a word instead.

## 9. Mockups (`design/mockups/`)

`index.html` shows every screen in a phone frame; each screen is also its own file,
`<screen>[-<state>].<lang>.html`, for `en`, `es` and `ja`:

`first-run`, `import-error`, `import-paste`, `progress`, `which-one`,
`which-one-dates`, `overview`, `overview-empty`, `chats`, `chats-empty`; for section 2 `report-balance`, `report-rhythm`,
`report-warmth`, `report-words`, `report-thin` (a chat that is too short), `consent`,
`consent-numbers`, `written-offer`, `written-offline`, `written-sending`, `written-error`, `written`;
for section 3 `reply`, `reply-note`, `reply-nochat`, `reply-chats`, `reply-stop`, `reply-stop-silence`,
`reply-stop-crisis`, `reply-preview`, `reply-preview-doubt`, `reply-left`, `reply-wait`, `reply-options`, `reply-local`, `reply-shot`,
`reply-shot-check`; for section 4 `start`, `start-offline`, `import`, `guide-<app>`, `pick`, `merge`,
`history`, `history-empty`, `settings`, `settings-copy`, `settings-delete`, `settings-revoke`.

They link only `tokens.css` and `base.css` (the contact sheet adds `frame.css` for the phone
bezel). The section-2 screens come from `node design/tools/build-report-mockups.mjs` (run it first), which
takes every interface word from `docs/PRODUCT.md` by key; the messages and the written report in them
are fiction from `design/tools/report-samples.mjs`. `node design/tools/build-reply-mockups.mjs` does the same
for section 3 (`reply-samples.mjs`), `build-product-mockups.mjs` for section 4, and `node design/tools/shoot.mjs OUTDIR` photographs any of them at
320, 390 and 1280 px, light and dark, and fails when one is wider than its screen. The rest come from
`node design/tools/build-mockups.mjs`, from one description per
screen so the three languages cannot drift; the words are copies of `docs/PRODUCT.md`, which
stays the source of truth. The numbers are the fictional sample chat in `reference/examples/`.

## 10. Known limits

- `word-break: auto-phrase` (phrase-aware Japanese line breaks) works in Chromium only today.
  WebKit and Firefox break Japanese headings wherever the line ends, which is legal but less
  pretty. If it matters before the App Store wrap, mark phrase boundaries in the Japanese
  strings with `<wbr>` and set `word-break: keep-all` on headings.
- System fonts mean the interface looks slightly different on each platform. That is the
  price of loading nothing; the type scale was checked with Inter-like and Noto CJK metrics.
- `--line` (card hairlines) is under 3:1 on purpose; see section 2.
