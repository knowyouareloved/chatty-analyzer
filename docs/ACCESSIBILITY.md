# Accessibility

What RUMU does for people who use large text, a keyboard, a screen reader or a small window, how
each claim is checked, and what only a person with a phone can check.

The aim is WCAG 2.2, level AA. No outside audit has been made, so RUMU does not claim conformance
anywhere, in the store or on a page.

## Checked by a machine, on every screen and state

`node app/tests/smoke.mjs` runs these with the rest of the browser test. `RUMU_SMOKE_ONLY=access`
runs them alone. The list of screens and states is `app/tests/tour.mjs`: 63 of them, errors, empty
screens, open dialogs and a service that is down included. A new state belongs on that list.

| What | How | Where |
| --- | --- | --- |
| Names, roles, contrast, order of headings, landmarks | axe-core, every WCAG 2.2 A and AA rule and its best practices; nothing may be left, of any impact | Chromium: English light, Spanish dark, Japanese light |
| Text at 200% | no sideways scrolling, no control past the edge, no title cut off, no words squeezed into a column of letters, no number broken over two lines, no two controls over one another | the same |
| Another font | all of these measurements once more in a wide font (DejaVu Sans, which a computer without our fonts falls back to), at 320 px and at 200%: a number stays on one line with its unit | Chromium: three languages |
| A window 320 px wide (which is a desktop window at 400%) | the same checks | the same |
| Size of what is pressed | at least 24 x 24 px, links inside a sentence excepted; the design asks for 44 | the same |
| Keyboard alone | from the first screen to a copied draft with Tab, Space, Enter, arrows and Escape; the focus is visible at every stop, lands on the heading of a new screen, and goes back to the button that opened a dialog | Chromium, Firefox |

The contrast of every colour pair in the design is also calculated by the design's own check
(see DESIGN-SYSTEM.md).

## Built in

- Every chart has a sentence that says what it shows and the same numbers as a table. Two people
  are never told apart by colour alone: one line is dashed, one dot is hollow.
- What changes without a new screen (a draft arrives, something was copied, an import moves on) is
  announced in a live region.
- Movement stops when the phone asks for less of it.
- The labels at the foot of the page grow by a third and no further, because four of them have to
  stay side by side. Everything else follows the size of the text.

## Not checked, and why

- **How it sounds.** axe sees that a name exists, not that it makes sense when read aloud. No screen
  reader has been run. The list below is for that.
- **Keyboard in WebKit.** Safari skips links with Tab unless a setting of the Mac is on, so the
  walk is not run there.
- **Large text of iOS inside the native app.** The text size of the phone reaches a web view only
  through the shell; the checks above enlarge the page itself.
- **Switch control, voice control, forced colours of Windows.** Not tried.

## For a person with an iPhone, about 20 minutes

Turn VoiceOver on (Settings, Accessibility) and use the sample chat.

1. The first screen: the age box says what it is and whether it is ticked.
2. Start, sample: the heading is read first. Swipe through the overview: each tile says its number
   and what it counts, as one thing or as two that follow one another.
3. A chart: one sentence, then "Show as a table". The table is read row by row with its headings.
4. Reply: type a message, choose a tone, go on. On the preview, every switch says which part of the
   chat it leaves out.
5. When the drafts arrive, it is said without searching for it. "Copy" is answered with "Copied".
6. Type "stop texting me" as their message: the stop screen is read from its heading, calmly and in
   order.
7. Delete a chat: the dialog is announced, the screen behind it cannot be reached, and closing it
   leads back to the button.
8. Set the largest text size in Settings, Display, and open every tab once.

Write down what was confusing even where nothing was wrong: that is the part no tool finds.
