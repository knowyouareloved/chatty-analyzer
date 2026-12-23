import { expect, it } from 'vitest';
import { realCore } from '../engine/real-core';
import { testEngine, testServices } from '../test/app';
import { answerWho } from './answerWho';
import { findKnown, keepRead, openBrought, updateKnown } from './bringIn';
it('changing who you are while another tab adds a newer export', async () => {
  const s = testServices({ engine: testEngine(realCore) });
  const l = (d: number, w: string, t: string) => `[${d}/01/2025, 10:00:00] ${w}: ${t}`;
  const first = [l(13, 'Ana', 'uno'), l(14, 'Leo', 'dos')].join('\n');
  const bring = async (t: string) => { const o = await openBrought(s, { kind: 'text', name: 'a.txt', text: t }); if (!o || !('read' in o)) throw new Error('?'); return o.read; };
  const chat = await answerWho(s, (await keepRead(s, await bring(first)))!, 'Leo');
  const slow = { ...s, engine: { ...s.engine, analyze: async (...a: Parameters<typeof s.engine.analyze>) => { const r = await s.engine.analyze(...a); await updateKnown(s, (await findKnown(s, await bring(`${first}\n${l(15, 'Ana', 'tres')}`)))!); return r; } } };
  await answerWho(slow, chat, 'Ana').catch(() => 'refused');
  const now = (await s.storage.listChats())[0]!; const n = (await s.storage.getMessages(now.id))!.ts.length; const st = (await s.storage.getStats(now.id))!.stats.totals.messages;
  expect({ record: now.messageCount, numbers: st }).toEqual({ record: n, numbers: n });
});
