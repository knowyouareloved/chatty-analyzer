// Bringing chats in with the real core, from files as the apps would write them (invented here).
import { zipSync, strToU8 } from 'fflate';
import { expect, it } from 'vitest';
import { realCore } from '../engine/real-core';
import { textsOf } from '../engine/compact';
import { testEngine, testServices } from '../test/app';
import { answerWho } from './answerWho';
import { findKnown, keepRead, nothingNew, openBrought, updateKnown } from './bringIn';
const services = () => testServices({ engine: testEngine(realCore) });
const text = (name: string, t: string) => ({ kind: 'text' as const, name, text: t });
const line = (d: string, who: string, t: string) => `[${d}] ${who}: ${t}`;
async function store(s: ReturnType<typeof services>, t: string, me: string, order?: 'dmy' | 'mdy') {
  const o = await openBrought(s, text('a.txt', t)); if (!o || !('read' in o)) throw new Error('?');
  return answerWho(s, (await keepRead(s, o.read))!, me, order);
}
it('an undecided newer export follows the stored order, whichever the user said', async () => {
  for (const order of ['mdy', 'dmy'] as const) {
    const s = services();
    const first = [line('01/02/2025, 10:00:00', 'Ana', 'hola'), line('02/02/2025, 10:00:00', 'Leo', 'hey')].join('\n');
    const chat = await store(s, first, 'Leo', order);
    expect(chat.dateOrder).toBe(order);
    const o = await openBrought(s, text('b.txt', `${first}\n${line('03/02/2025, 10:00:00', 'Ana', 'nuevo')}`)); if (!o || !('read' in o)) throw new Error('?');
    const known = await findKnown(s, o.read);
    expect(known!.merged).toMatchObject({ added: 1, already: 2 });
    const now = await updateKnown(s, known!);
    expect(now!.lastIso).toBe(order === 'mdy' ? '2025-03-02T10:00:00' : '2025-02-03T10:00:00');
  }
});
it('puts right a chat whose dates were read the wrong way round, when the newer file proves it', async () => {
  const s = services();
  const first = [line('01/02/2025, 10:00:00', 'Ana', 'hola guapa'), line('02/02/2025, 10:00:00', 'Leo', 'hey you there'), line('03/02/2025, 10:00:00', 'Ana', 'que tal')].join('\n');
  await store(s, first, 'Leo', 'mdy');
  const bring = async (t: string) => { const o = await openBrought(s, text('b.txt', t)); if (!o || !('read' in o)) throw new Error('?'); return (await findKnown(s, o.read))!; };
  const known = await bring(`${first}\n${line('13/02/2025, 10:00:00', 'Ana', 'nuevo')}`);
  expect(known.merged).toMatchObject({ added: 1, already: 3, datesTurned: true });
  expect(nothingNew(known)).toBe(false);
  expect(await updateKnown(s, known)).toMatchObject({ dateOrder: 'dmy', firstIso: '2025-02-01T10:00:00', lastIso: '2025-02-13T10:00:00', messageCount: 4 });
  expect(nothingNew(await bring(first))).toBe(true); // an undecided file is now read the right way
});
it('two Anas: the one that shares messages wins, and an unrelated one is not touched', async () => {
  const s = services();
  const a = await store(s, [line('13/01/2025, 10:00:00', 'Ana', 'uno'), line('14/01/2025, 10:00:00', 'Leo', 'dos')].join('\n'), 'Leo');
  await store(s, [line('13/03/2025, 10:00:00', 'Ana', 'tres'), line('14/03/2025, 10:00:00', 'Leo', 'cuatro')].join('\n'), 'Leo');
  const o = await openBrought(s, text('b.txt', [line('14/01/2025, 10:00:00', 'Leo', 'dos'), line('15/01/2025, 10:00:00', 'Ana', 'cinco')].join('\n'))); if (!o || !('read' in o)) throw new Error('?');
  const known = await findKnown(s, o.read);
  expect(known!.stored.id).toBe(a.id);
  await s.storage.deleteChat(a.id);
  expect(await updateKnown(s, known!)).toBeNull();
});
it('an Instagram zip again, a week later', async () => {
  const s = services();
  const chat = (n: number, other: string, both = true) => strToU8(JSON.stringify({ participants: [{ name: other }, { name: 'Leo' }], title: other, thread_path: 'inbox/x', messages: Array.from({ length: n }, (_, i) => ({ sender_name: both && i % 2 ? 'Leo' : other, timestamp_ms: Date.UTC(2025, 0, 13, 10, i * 7), content: `m ${i} ${other}` })).reverse() }));
  const zip = (n: number) => { const b = zipSync({ 'a/messages/inbox/maya_1/message_1.json': chat(n, 'Maya'), 'a/messages/inbox/ren_2/message_1.json': chat(4, 'Ren'), 'a/messages/inbox/shop_3/message_1.json': chat(4, 'Shop', false), 'a/media/x.jpg': new Uint8Array(1000) }); return { kind: 'file' as const, name: 'instagram.zip', bytes: b }; };
  const one = await openBrought(s, zip(10)); if (!one || !('choose' in one)) throw new Error('?');
  expect(one.choose).toMatchObject({ groups: 0, solo: 1, owner: 'Leo' });
  const maya = one.choose.chats.find((c) => c.name === 'Maya')!;
  const read = await openBrought(s, zip(10), { pick: maya.id, owner: 'Leo' }); if (!read || !('read' in read)) throw new Error('?');
  await answerWho(s, (await keepRead(s, read.read))!, 'Leo');
  const again = await openBrought(s, zip(10), { pick: maya.id }); if (!again || !('read' in again)) throw new Error('?');
  expect(nothingNew((await findKnown(s, again.read))!)).toBe(true);
  const later = await openBrought(s, zip(14), { pick: maya.id }); if (!later || !('read' in later)) throw new Error('?');
  const known = (await findKnown(s, later.read))!;
  expect(known.merged).toMatchObject({ added: 4, already: 10 });
  const now = (await updateKnown(s, known))!;
  expect(textsOf((await s.storage.getMessages(now.id))!)).toHaveLength(14);
  expect(now.me).toBe('Leo');
});
