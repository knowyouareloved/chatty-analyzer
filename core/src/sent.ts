// SentStats: the part of the statistics that leaves the device with a narrative request.
//
// The rule is "nothing that is not needed". What a writer needs is the numbers a paragraph
// can rest on; what it does not need is anything that carries message text or names past the
// excerpts the user reviews. So, compared with Stats:
//
//   sent      who, range (dates only), totals, shares and both (derived from totals), monthly
//             (latest 60 months), hours, weekdays, the three longest streaks and silences,
//             avg_len, kinds, call_minutes, line_call_minutes,
//             reply_median_min, lexicon (labels with a count), top_emoji (5 each),
//             ja.affection / ja.sorry / ja.lexicon, safety (flag counts and dates)
//   not sent  people (real names: the request's `names` carries what the user chose),
//             months (the keys of monthly), daily (one entry per day: bulky, and the record
//             day, streak and silence are already in totals), top_words and ja.top_words
//             (words from the chat that the user would have to read fifty of to approve, and
//             that can be names), longest_messages (message text: sent, masked, as excerpts
//             or not at all), ja.monthly (the monthly split is not needed for the ledger)
//
// Keys keep the names and the A / B layout of Stats, so a claim path such as
// "reply_median_min.A" means the same thing on the device and for the model. `who` says which
// of A and B is the reader.
import type { Message } from './model';
import { findSafetyFlags } from './safety';
import { shareOf, type MonthStats, type PerPerson, type Silence, type Stats, type Streak, type Who } from './stats';

export const SENT_MONTHS_MAX = 60;
export const SENT_EMOJI_MAX = 5;

export interface SentStats {
  /** Which of A and B is the reader. */
  who: Record<Who, 'you' | 'them'>;
  /** First and last day of the chat, 'YYYY-MM-DD'. */
  range: [string, string];
  totals: Stats['totals'];
  /** Text messages and conversation starts of both people together. */
  both: { text: number; initiations: number };
  /** Each person's share (0 to 1, three decimals) of the text messages and of the starts. */
  shares: { text: PerPerson<number>; initiations: PerPerson<number> };
  monthly: Record<string, MonthStats>;
  hours: Record<Who, number[]>;
  /** Text messages per day of the week, Monday first. */
  weekdays?: Record<Who, number[]>;
  /** The three longest runs of consecutive days with messages, and the three longest silences
   *  with who wrote first afterwards. */
  streaks?: Streak[];
  silences?: Silence[];
  /** Average length of a text message in characters. */
  avg_len?: PerPerson<number>;
  kinds: Stats['kinds'];
  call_minutes: PerPerson<number>;
  line_call_minutes?: PerPerson<number>;
  reply_median_min: Record<Who, number | null>;
  /** The phrase ledger, labels nobody used left out. */
  lexicon: Record<string, PerPerson<number>>;
  top_emoji: Record<Who, [string, number][]>;
  ja?: { affection: PerPerson<number>; sorry: PerPerson<number>; lexicon: Record<string, PerPerson<number>> };
  /** Safety flags the chat raises: how many messages, first and last day. Empty when none. */
  safety: Record<string, { count: number; first: string; last: string }>;
}

const used = (ledger: Record<string, PerPerson<number>>): Record<string, PerPerson<number>> => {
  const out: Record<string, PerPerson<number>> = {};
  for (const [label, n] of Object.entries(ledger)) {
    // A label with a dot could not be addressed by a claim path; none exists today.
    if (((n.A ?? 0) > 0 || (n.B ?? 0) > 0) && !label.includes('.')) out[label] = { ...n };
  }
  return out;
};

export const SENT_RUNS_MAX = 3;

/** The stats as they would be sent. `me` is the reader's name as it appears in the chat; when
 *  it is neither person, B is taken to be the reader (the convention of computeStats). */
export function buildSentStats(messages: readonly Message[], stats: Stats, me: string): SentStats {
  const you: Who = me === stats.people.A && me !== stats.people.B ? 'A' : 'B';
  const { A, B } = stats.people;
  const monthly: Record<string, MonthStats> = {};
  for (const month of stats.months.slice(-SENT_MONTHS_MAX)) {
    const m = stats.monthly[month];
    if (m && !month.includes('.')) monthly[month] = { count: { ...m.count }, init: { ...m.init }, avg_len: { ...m.avg_len }, affection: { ...m.affection }, sorry: { ...m.sorry } };
  }
  const safety: SentStats['safety'] = {};
  for (const f of findSafetyFlags(messages.filter((m) => m.sender === A || m.sender === B))) {
    safety[f.flag] = { count: f.count, first: f.firstIso.slice(0, 10), last: f.lastIso.slice(0, 10) };
  }
  const t = stats.totals;
  const sent: SentStats = {
    who: { A: you === 'A' ? 'you' : 'them', B: you === 'B' ? 'you' : 'them' },
    range: [stats.range[0].slice(0, 10), stats.range[1].slice(0, 10)],
    totals: {
      ...t, text: { ...t.text }, initiations: { ...t.initiations }, record_day: [...t.record_day],
      longest_silence: t.longest_silence ? [...t.longest_silence] : null,
    },
    both: { text: (t.text.A ?? 0) + (t.text.B ?? 0), initiations: (t.initiations.A ?? 0) + (t.initiations.B ?? 0) },
    shares: { text: shareOf(t.text), initiations: shareOf(t.initiations) },
    monthly,
    hours: { A: [...stats.hours.A], B: [...stats.hours.B] },
    kinds: { A: { ...stats.kinds.A }, B: { ...stats.kinds.B } },
    call_minutes: { ...stats.call_minutes },
    reply_median_min: { ...stats.reply_median_min },
    lexicon: used(stats.lexicon),
    top_emoji: {
      A: stats.top_emoji.A.slice(0, SENT_EMOJI_MAX).map(([e, n]) => [e, n]),
      B: stats.top_emoji.B.slice(0, SENT_EMOJI_MAX).map(([e, n]) => [e, n]),
    },
    safety,
  };
  const d = stats.derived; // absent in stats stored before this key existed
  if (d) {
    sent.weekdays = { A: [...d.weekdays.A], B: [...d.weekdays.B] };
    sent.streaks = d.streaks.slice(0, SENT_RUNS_MAX).map((x) => ({ ...x }));
    sent.silences = d.silences.slice(0, SENT_RUNS_MAX).map((x) => ({ ...x }));
    sent.avg_len = { ...d.avg_len };
  }
  if (stats.line_call_minutes) sent.line_call_minutes = { ...stats.line_call_minutes };
  if (stats.ja) sent.ja = { affection: { ...stats.ja.affection }, sorry: { ...stats.ja.sorry }, lexicon: used(stats.ja.lexicon) };
  return sent;
}
