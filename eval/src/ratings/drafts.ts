// Sheet 2: do the drafts sound like the person? For every case with a chat, the page shows some
// of the person's own messages, the message to answer, and drafts from several sources in a
// shuffled order: the runs that are compared (`npm run eval` with a name writes them), and always
// a line this person really wrote, as the best that can be reached. The reader judges sound and
// use, not knowing which is which.
import type { ReplyOption } from '@rumu/core';
import { chatOf, REPLY_CASES } from '../replies/cases';
import { nameless, ratio, sheetRng, shuffled, type Answers, type Sheet } from './sheet';

export interface DraftsKey { sheet: 'drafts'; items: Record<string, { source: string; case: string }> }
export interface DraftRun { name: string; drafts: ReadonlyMap<string, readonly ReplyOption[]> }
export const OWN = 'their own words';

export function draftsSheet(runs: readonly DraftRun[], seed = 82): { sheet: Sheet; key: DraftsKey } {
  const r = sheetRng(seed);
  const key: DraftsKey = { sheet: 'drafts', items: {} };
  const items: Sheet['items'][number][] = [];
  for (const c of REPLY_CASES.filter((x) => x.writers !== undefined && x.kind === 'chat')) {
    const mine = chatOf(c.lang, c.writers as readonly [number, number]).messages.filter((m) => m.sender === 'Kai').map((m) => m.text);
    const start = r.below(mine.length - 12);
    const samples = mine.slice(start, start + 5);
    const own = mine[start + 5 + r.below(6)] as string;
    const drafts = runs.flatMap((run) => { const list = run.drafts.get(c.id) ?? []; return list.length === 0 ? [] : [{ source: run.name, text: (list[r.below(list.length)] as ReplyOption).text }]; });
    for (const d of shuffled([...drafts, { source: OWN, text: own }], r)) {
      const id = nameless(items.length);
      key.items[id] = { source: d.source, case: c.id };
      items.push({ id, group: `${c.id}: how this person writes: ${samples.map((s) => `“${s}”`).join('  ')}`, context: [`They received: ${c.input.incoming}`], text: d.text });
    }
  }
  return {
    key,
    sheet: {
      name: 'drafts', title: 'Who wrote this?',
      intro: ['Each part shows five messages somebody wrote, a message they received, and some lines that could be theirs.', 'Look at how the lines are written, not at what they say: some do not answer the message, and that is fine for the first question. Leave out a language you do not read well.'],
      questions: [
        { id: 'sound', label: 'Written the way this person writes?', answers: [['yes', 'yes'], ['no', 'no'], ['unsure', 'I cannot tell']] },
        { id: 'send', label: 'Would it do as an answer?', answers: [['yes', 'yes'], ['no', 'no']] },
      ],
      items,
    },
  };
}

export function scoreDrafts(key: DraftsKey, answers: Answers): string[] {
  const all = Object.entries(key.items).map(([id, k]) => ({ ...k, ...answers[id] })) as { source: string; case: string; sound?: string; send?: string }[];
  const sources = [...new Set(all.map((i) => i.source))].sort((a, b) => Number(a === OWN) - Number(b === OWN));
  const out = sources.map((s) => {
    const mine = all.filter((i) => i.source === s);
    const sound = mine.filter((i) => i.sound === 'yes' || i.sound === 'no');
    const send = mine.filter((i) => i.send !== undefined);
    return `${s}: sounds like the person ${ratio(sound.filter((i) => i.sound === 'yes').length, sound.length)}; would do as an answer ${ratio(send.filter((i) => i.send === 'yes').length, send.length)}`;
  });
  // Two runs on the same cases: how often one was taken and the other not.
  const runs = sources.filter((s) => s !== OWN);
  for (let i = 0; i < runs.length; i++) {
    for (let j = i + 1; j < runs.length; j++) {
      const both = [...new Set(all.map((x) => x.case))].flatMap((c) => { const a = all.find((x) => x.case === c && x.source === runs[i])?.sound; const b = all.find((x) => x.case === c && x.source === runs[j])?.sound; return (a === 'yes' || a === 'no') && (b === 'yes' || b === 'no') ? [[a, b] as const] : []; });
      const first = both.filter(([a, b]) => a === 'yes' && b === 'no').length;
      const second = both.filter(([a, b]) => a === 'no' && b === 'yes').length;
      out.push(`${runs[i]} against ${runs[j]}, ${both.length} cases: only the first sounds right in ${first}, only the second in ${second}. ${Math.abs(first - second) < 2 * Math.sqrt(first + second) || first + second < 6 ? 'That is no difference one could rely on.' : 'That is more than chance would do.'}`);
    }
  }
  return out;
}
