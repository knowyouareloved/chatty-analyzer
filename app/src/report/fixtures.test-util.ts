import type { SafetyFlag, Stats } from '../core';
import { chatRecord, compact, statsFixture } from '../storage/fixtures.test-util';
import { renderScreen, testServices, type RenderedScreen } from '../test/app';
import { settle } from '../test/render';
import type { Language } from '../storage';
import type { ReactElement } from 'react';

// A chat with enough in it for every section of the report. Synthetic.

export function richStats(): Stats {
  const s = statsFixture('Maya Ortiz', 'Leo Brandt'); // A = them (Maya), B = you (Leo)
  s.range = ['2025-01-10T11:11:00', '2025-03-20T22:00:00'];
  s.months = ['2025-01', '2025-02', '2025-03'];
  s.monthly = {
    '2025-01': { count: { A: 239, B: 230 }, init: { A: 13, B: 9 }, avg_len: { A: 10.5, B: 5.4 }, affection: { A: 5, B: 6 }, sorry: { B: 4 } },
    '2025-02': { count: { A: 340, B: 317 }, init: { A: 10, B: 10 }, avg_len: { A: 11, B: 6 }, affection: { A: 2 }, sorry: {} },
    '2025-03': { count: { A: 100, B: 300 }, init: { A: 4, B: 12 }, avg_len: { A: 9, B: 7 }, affection: { B: 1 }, sorry: {} },
  };
  s.totals = {
    messages: 1550,
    text: { A: 679, B: 847 },
    initiations: { A: 27, B: 31 },
    days_active: 66,
    record_day: ['2025-02-14', 67],
    longest_silence_days: 5,
    longest_silence: ['2025-02-20', '2025-02-26'],
    longest_streak_days: 31,
    late_night_share: 0.113,
  };
  s.kinds = { A: { text: 679, media: 12 }, B: { text: 847, media: 10, call: 2 } };
  s.hours.A[14] = 300;
  s.hours.B[14] = 400;
  s.hours.A[22] = 379;
  s.hours.B[9] = 447;
  s.daily = { '2025-01-10': 28, '2025-01-11': 60, '2025-01-13': 38, '2025-02-14': 67 };
  s.lexicon = { 'baby / babe': { A: 219 }, 'mi amor / amor': {}, goodnight: { B: 127, A: 68 }, 'haha / lol': { A: 510, B: 523 }, sorry: { B: 54 } };
  s.top_words = { A: [['pasta', 323], ['class', 321]], B: [['lmk', 260]] };
  s.top_emoji = { A: [['🥺', 263]], B: [] };
  s.longest_messages = {
    A: [[194, '2025-02-03T16:11:15', 'you laughed when i told you i felt left out']],
    B: [[52, '2025-02-27T09:00:00', 'i love you too. proud of you for the interview today']],
  };
  s.reply_median_min = { A: 5, B: 2 };
  return s;
}

export const controlFlag: SafetyFlag = { flag: 'control', count: 2, firstIso: '2025-01-10T11:11:00', lastIso: '2025-01-11T09:00:00' };

/** Store a chat with the given numbers and render a screen for it. */
export async function showFor(
  ui: (chat: ReturnType<typeof chatRecord>) => ReactElement,
  options: { stats?: Stats; flags?: SafetyFlag[]; lang?: Language; store?: boolean } = {},
): Promise<RenderedScreen> {
  const services = testServices();
  const chat = chatRecord('one', { me: 'Leo Brandt', meAnswered: true });
  await services.storage.saveChat(chat, compact());
  if (options.store !== false) {
    await services.storage.saveStats({ chatId: 'one', me: 'Leo Brandt', stats: options.stats ?? richStats(), flags: options.flags ?? [], computedAt: 1 });
  }
  const view = renderScreen(ui(chat), { services, lang: options.lang ?? 'en', chats: [chat], settings: { ageConfirmed: { age: 18, at: 1 } } });
  await settle();
  return view;
}
