// rankReplies: the order the options are shown in. It says which draft sounds most like the
// reader, never which one "works best": nothing here knows how a message will be received.
//
// Two things decide: how well a draft fits the reader's style (styleFit), and which traits the
// reader's own thumbs have favoured ("sounds like me", "not me"). The thumbs are kept by the app
// with its history; the core counts them afresh each time and sends them nowhere.
import { cpLength } from './py';
import type { ReplyFeedback, ReplyOption, ReplyRequest } from './reply-types';
import { emojiOf, endingOf, isPolite, laughOf, startsWithCapital, styleFit } from './style';

/** The traits a thumb is taken to be about. */
export function traitsOf(text: string): string[] {
  const n = cpLength(emojiOf(text).reduce((t, e) => t.replace(e, ''), text).trim()); // an emoji is a trait of its own
  const cap = startsWithCapital(text);
  const polite = isPolite(text);
  return [
    `length:${n <= 12 ? 'tiny' : n <= 30 ? 'short' : n <= 80 ? 'middle' : 'long'}`,
    `emoji:${emojiOf(text).length > 0}`,
    `asks:${/[?？]/.test(text)}`,
    `ending:${endingOf(text)}`,
    `laugh:${laughOf(text) !== null}`,
    ...(cap === null ? [] : [`capital:${cap}`]),
    ...(polite === null ? [] : [`polite:${polite}`]),
  ];
}

/** How many of the latest thumbs count: taste changes. */
export const FEEDBACK_MAX = 100;
/** One thumb should nudge, ten should decide: imagined thumbs each way for every trait. */
const PRIOR = 2;

/** For each trait, how much the thumbs favour it (log of the odds, 0 without any). */
export function tasteOf(feedback: readonly ReplyFeedback[], vibe: ReplyRequest['vibe']): Map<string, number> {
  const latest = new Map<string, ReplyFeedback>();
  for (const f of [...feedback].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)).slice(-FEEDBACK_MAX)) latest.set(f.text, f);
  const up = new Map<string, number>();
  const down = new Map<string, number>();
  let ups = 0;
  let downs = 0;
  for (const f of latest.values()) {
    const weight = f.vibe === vibe ? 1 : 0.5; // another mood says less about this one
    if (f.up) ups += weight;
    else downs += weight;
    for (const t of traitsOf(f.text)) (f.up ? up : down).set(t, ((f.up ? up : down).get(t) ?? 0) + weight);
  }
  const out = new Map<string, number>();
  const base = Math.log((ups + PRIOR) / (downs + PRIOR));
  for (const t of new Set([...up.keys(), ...down.keys()])) out.set(t, Math.log(((up.get(t) ?? 0) + PRIOR) / ((down.get(t) ?? 0) + PRIOR)) - base * 0.5);
  return out;
}

/** The options, best fit first. Without a style and without thumbs the model's order stays. */
export function rankReplies(options: readonly ReplyOption[], request: ReplyRequest, feedback: readonly ReplyFeedback[] = []): ReplyOption[] {
  const taste = tasteOf(feedback, request.vibe);
  const score = (o: ReplyOption): number => {
    const fit = request.style === undefined ? 0 : styleFit(o.text, request.style) * 0.5;
    return fit + traitsOf(o.text).reduce((s, t) => s + (taste.get(t) ?? 0), 0);
  };
  return options.map((o, i) => ({ o, i, s: score(o) })).sort((a, b) => b.s - a.s || a.i - b.i).map(({ o }) => o);
}
