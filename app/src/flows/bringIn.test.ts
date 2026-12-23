import { describe, expect, it, vi } from 'vitest';
import { textsOf } from '../engine/compact';
import type { ImportInput } from '../engine/protocol';
import { CHAT_TEXT, standInCore } from '../engine/stand-in-core.test-util';
import type { Services } from '../services';
import { testEngine, testServices } from '../test/app';
import { answerWho } from './answerWho';
import { findKnown, keepRead, leaveNote, noteFor, nothingNew, openBrought, updateKnown, type Known, type Read } from './bringIn';
import { importAndStore, SaveFailure } from './importChat';

const text = (chat: string, name = 'chat.txt'): ImportInput => ({ kind: 'text', name, text: chat });
const file = (chat: string, name = 'export.json'): ImportInput => ({ kind: 'file', name, bytes: new TextEncoder().encode(chat) });

const LEO = '2025-03-01T10:00:00|Ana|hey\n2025-03-01T10:01:00|Leo Brandt|hey you';
const TOM = '2025-02-01T10:00:00|Tom|match on sunday?\n2025-02-01T10:05:00|Leo Brandt|sure';
const GROUP = `${LEO}\n2025-03-01T10:02:00|Bea|me too`;
const SOLO = '2025-01-01T10:00:00|Bot|your code';
const several = (...chats: [string, string][]) => chats.map(([name, chat]) => `== ${name} ==\n${chat}\n`).join('');

async function read(services: Services, input: ImportInput, pick?: string): Promise<Read> {
  const opened = await openBrought(services, input, pick === undefined ? {} : { pick });
  if (!opened || !('read' in opened)) throw new Error('not one chat');
  return opened.read;
}

/** A stored chat whose "you" is Leo. */
async function stored(services: Services, chat = CHAT_TEXT) {
  return answerWho(services, (await importAndStore(services, text(chat)))!, 'Leo Brandt');
}

describe('opening what was brought', () => {
  it('reads a file with one chat', async () => {
    const services = testServices();
    expect((await read(services, text(CHAT_TEXT))).result.participants).toHaveLength(2);
    expect(await services.storage.listChats()).toEqual([]);
  });

  it('lists the chats between two people and counts the rest', async () => {
    const opened = await openBrought(testServices(), file(several(['Ana', LEO], ['Tom', TOM], ['Trip', GROUP], ['Bot', SOLO])));
    expect(opened).toMatchObject({ choose: { groups: 1, solo: 1 } });
    expect(opened && 'choose' in opened && opened.choose.chats.map((c) => c.name)).toEqual(['Ana', 'Tom']);
  });

  it('opens the only chat between two people without asking which', async () => {
    const chosen = await read(testServices(), file(several(['Trip', GROUP], ['Tom', TOM])));
    expect(chosen.pick).toBe('Tom');
    expect(chosen.result.participants.map((p) => p.name)).toEqual(['Tom', 'Leo Brandt']);
  });

  it('says so when there are only groups', async () => {
    await expect(openBrought(testServices(), file(several(['Trip', GROUP], ['Trip 2', GROUP])))).rejects.toMatchObject({ code: 'no-chats' });
  });

  it('gives nothing back once cancelled', async () => {
    expect(await openBrought(testServices(), text(CHAT_TEXT), { cancelled: () => true })).toBeNull();
  });
});

describe('a chat that is already here', () => {
  const MORE = `${CHAT_TEXT}\n2025-01-12T08:00:00|Leo Brandt|morning`;

  it('is found by its two names and the messages in both, and nothing is stored by looking', async () => {
    const services = testServices();
    const chat = await stored(services);
    const known = (await findKnown(services, await read(services, text(MORE))))!;
    expect(known.stored).toEqual(chat);
    expect(known.merged).toMatchObject({ added: 1, already: 3, changed: 0, clockShift: 0 });
    expect(nothingNew(known)).toBe(false);
    expect((await services.storage.getChat(chat.id))!.messageCount).toBe(3);
  });

  it('has nothing new when the same file comes again, or an older one', async () => {
    const services = testServices();
    await stored(services, MORE);
    expect(nothingNew((await findKnown(services, await read(services, text(MORE))))!)).toBe(true);
    expect(nothingNew((await findKnown(services, await read(services, text(CHAT_TEXT))))!)).toBe(true);
  });

  it('is not nothing when a message was deleted since', async () => {
    const services = testServices();
    const chat = await stored(services);
    const engine = testEngine({
      ...standInCore,
      parseChat: (t) => {
        const parsed = standInCore.parseChat(t);
        return { ...parsed, messages: parsed.messages.map((m, i) => (i === 0 ? { ...m, kind: 'deleted' as const, text: '' } : m)) };
      },
    });
    const known = (await findKnown({ ...services, engine }, await read({ ...services, engine }, text(CHAT_TEXT))))!;
    expect(known.merged).toMatchObject({ added: 0, already: 3, changed: 1 });
    expect(nothingNew(known)).toBe(false);
    await updateKnown(services, known);
    expect(textsOf((await services.storage.getMessages(chat.id))!)[0]).toBe('');
  });

  it('takes the stored chat that shares messages before one that only has the names', async () => {
    const services = testServices();
    const same = await stored(services);
    await stored(services, '2024-05-01T10:00:00|Maya Ortiz|another maya\n2024-05-01T10:01:00|Leo Brandt|hello');
    expect((await services.storage.listChats())[0]!.id).not.toBe(same.id);
    expect((await findKnown(services, await read(services, text(MORE))))!.stored.id).toBe(same.id);
  });

  it('still asks when only the names are the same, and nothing is in both', async () => {
    const services = testServices();
    await stored(services, '2024-05-01T10:00:00|Maya Ortiz|another maya\n2024-05-01T10:01:00|Leo Brandt|hello');
    const known = (await findKnown(services, await read(services, text(CHAT_TEXT))))!;
    expect(known.merged.already).toBe(0);
    expect(nothingNew(known)).toBe(false);
  });

  it('is not looked for among samples, unanswered chats, other names and other apps', async () => {
    const services = testServices();
    await importAndStore(services, text(CHAT_TEXT), { sample: true });
    await importAndStore(services, text(CHAT_TEXT));
    await stored(services, LEO);
    const line = await stored(services);
    await services.storage.updateChat(line.id, { source: 'line' });
    const merge = vi.spyOn(services.engine, 'merge');
    expect(await findKnown(services, await read(services, text(MORE)))).toBeNull();
    expect(merge).not.toHaveBeenCalled();
  });

  it('counts both WhatsApp formats as one app', async () => {
    const services = testServices();
    const chat = await stored(services);
    await services.storage.updateChat(chat.id, { source: 'whatsapp-android' });
    expect(await findKnown(services, await read(services, text(MORE)))).not.toBeNull();
  });

  it('reads undecided dates the way the stored chat was read', async () => {
    const services = testServices();
    const chat = await stored(services);
    await services.storage.updateChat(chat.id, { dateOrder: 'mdy' });
    const orders: (string | undefined)[] = [];
    const engine = testEngine({
      ...standInCore,
      parseChat: (t, o) => {
        orders.push(o?.dateOrder);
        return { ...standInCore.parseChat(t), dateOrder: o?.dateOrder ?? 'dmy', dateOrderDecided: o?.dateOrder !== undefined };
      },
    });
    const there = { ...services, engine };
    await findKnown(there, await read(there, text(MORE)));
    expect(orders).toEqual([undefined, 'mdy']);
  });

  describe('updated', () => {
    async function update(services: Services, known: Known) {
      const chat = await updateKnown(services, known);
      expect(chat).not.toBeNull();
      return chat!;
    }

    it('keeps its id, "you" and what was made from it, and gets the messages and the numbers', async () => {
      const services = testServices();
      const before = await stored(services);
      const known = (await findKnown(services, await read(services, text(MORE, 'newer.txt'))))!;
      const chat = await update(services, known);
      expect(chat).toMatchObject({ id: before.id, me: 'Leo Brandt', meAnswered: true, fileName: 'newer.txt', messageCount: 4, lastIso: '2025-01-12T08:00:00' });
      expect(await services.storage.listChats()).toEqual([chat]);
      expect(textsOf((await services.storage.getMessages(chat.id))!)).toEqual(['hiii', 'ya', 'pasta?', 'morning']);
      const numbers = (await services.storage.getStats(chat.id))!;
      expect(numbers.me).toBe('Leo Brandt');
      expect(numbers.stats.totals.messages).toBe(4);
      expect(numbers.stats.people.B).toBe('Leo Brandt');
    });

    it('does not write over a chat that changed or went meanwhile', async () => {
      const services = testServices();
      const chat = await stored(services);
      const [first, second] = [(await findKnown(services, await read(services, text(MORE))))!, (await findKnown(services, await read(services, text(MORE))))!];
      await update(services, first);
      const now = await services.storage.getChat(chat.id);
      expect(await updateKnown(services, second)).toBeNull();
      expect(await services.storage.getChat(chat.id)).toEqual(now);
      await services.storage.deleteChat(chat.id);
      expect(await updateKnown(services, second)).toBeNull();
      expect(await services.storage.listChats()).toEqual([]);
      expect(await services.storage.getMessages(chat.id)).toBeUndefined();
    });

    it('says when the device refuses to store it', async () => {
      const services = testServices();
      await stored(services);
      const known = (await findKnown(services, await read(services, text(MORE))))!;
      services.storage.replaceChat = () => Promise.reject(new DOMException('full', 'QuotaExceededError'));
      await expect(updateKnown(services, known)).rejects.toBeInstanceOf(SaveFailure);
    });
  });

  it('can be kept beside the other one', async () => {
    const services = testServices();
    await stored(services);
    const chat = await keepRead(services, await read(services, text(MORE)));
    expect(chat).toMatchObject({ me: null, meAnswered: false, messageCount: 4 });
    expect(await services.storage.listChats()).toHaveLength(2);
  });
});

describe('the owner of a file', () => {
  it('is kept with the chat when it is one of the two', async () => {
    const services = testServices();
    const chat = await keepRead(services, await read(services, file(several(['Ana', LEO], ['Tom', TOM])), 'Ana'));
    expect(chat).toMatchObject({ owner: 'Leo Brandt', me: null, meAnswered: false });
    expect((await importAndStore(services, text(CHAT_TEXT)))!).not.toHaveProperty('owner');
  });
});

describe('the note about an update', () => {
  it('is for one chat', () => {
    leaveNote({ chatId: 'a', added: 1, already: 2, changed: 0 });
    expect(noteFor('b')).toBeNull();
    expect(noteFor('a')?.added).toBe(1);
    leaveNote(null);
    expect(noteFor('a')).toBeNull();
  });
});
