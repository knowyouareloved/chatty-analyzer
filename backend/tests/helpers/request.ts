// A small, fictional, valid request. Tests change one thing at a time.
import type { NarrativeRequest } from '../../src/contract.ts';

/** Stats are loose here: the backend does not know their keys, and small ones read better. */
type Change = Partial<Omit<NarrativeRequest, 'stats'>> & { stats?: Record<string, unknown> };

export function sampleRequest(change: Change = {}): NarrativeRequest {
  return {
    v: 1,
    lang: 'en',
    names: { you: 'You', them: 'Them' },
    stats: {
      who: { A: 'them', B: 'you' },
      totals: { messages: 11739, text: { A: 6695, B: 4696 }, days_active: 411, longest_silence_days: 5, longest_streak_days: 38 },
      reply_median_min: { A: 5, B: 2 },
      lexicon: { goodnight: { A: 68, B: 127 } },
    },
    excerpts: [
      { id: 'e1', iso: '2025-03-01T23:10:00', sender: 'them', text: 'he checked my phone again', why: 'safety' },
      { id: 'e2', iso: '2025-06-02T09:00:00', sender: 'you', text: 'good morning sunshine', why: 'recent' },
    ],
    ...change,
  } as unknown as NarrativeRequest;
}
