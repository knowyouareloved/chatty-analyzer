import { describe, expect, it, vi } from 'vitest';
import { createShell, PIECE_BYTES, type Bridge } from './shell';

const item = { id: '0B9A', kind: 'file', name: 'WhatsApp Chat - Maya.zip', bytes: 3, at: '2026-12-23T10:00:00Z', url: 'capacitor://localhost/_capacitor_file_/x/content.zip' };

/** A phone: what was called on it, and what it answers. */
function phone(answers: Record<string, unknown> = {}) {
  const calls: [method: string, options: unknown][] = [];
  const listeners = new Set<() => void>();
  const bridge: Bridge = {
    isNativePlatform: () => true,
    async nativePromise(plugin, method, options) {
      expect(plugin).toBe('Shell');
      calls.push([method, options]);
      const answer = answers[method];
      if (answer instanceof Error) throw answer;
      return answer;
    },
    addListener: (plugin, event, callback) => {
      expect([plugin, event]).toEqual(['Shell', 'inbox']);
      listeners.add(callback);
      return { remove: async () => { listeners.delete(callback); } };
    },
  };
  return { bridge, calls, share: () => listeners.forEach((l) => l()) };
}

describe('inside the iOS shell', () => {
  it('lists what was shared and reads it as a file with its own name', async () => {
    const load = vi.fn(async () => ({ ok: true, blob: async () => new Blob(['zip'], { type: 'application/zip' }) }));
    const { bridge } = phone({ inbox: { items: [item] } });
    const [shared] = await createShell(bridge, load as unknown as typeof fetch).inbox();
    expect(shared).toMatchObject({ id: '0B9A', kind: 'file', name: item.name, bytes: 3 });
    expect(load).not.toHaveBeenCalled(); // nothing is read before somebody asks for it
    const file = await shared?.open();
    expect(load).toHaveBeenCalledWith(item.url);
    expect([file?.name, file?.type, file?.size]).toEqual([item.name, 'application/zip', 3]);
  });

  it('says so when the item has gone in the meantime', async () => {
    const gone = createShell(phone({ inbox: { items: [item] } }).bridge, (async () => new Response(null, { status: 404 })) as unknown as typeof fetch);
    await expect((await gone.inbox())[0]?.open()).rejects.toThrow('gone');
  });

  it('leaves out what is not an item, and takes a failing inbox for an empty one', async () => {
    const odd = [null, 7, {}, { ...item, kind: 'video' }, { ...item, url: undefined }, item];
    expect(await createShell(phone({ inbox: { items: odd } }).bridge).inbox()).toHaveLength(1);
    for (const inbox of [undefined, null, {}, { items: 'x' }, new Error('no group')]) expect(await createShell(phone({ inbox }).bridge).inbox()).toEqual([]);
  });

  it('tells a saved file from a closed sheet and from a failure', async () => {
    const save = (answer: unknown) => createShell(phone({ save: answer }).bridge).save('rumu.json', new Blob(['{}']));
    expect([await save({ saved: true }), await save({ saved: false }), await save(new Error('disk'))]).toEqual(['saved', 'closed', 'failed']);
  });

  it('carries a large file over in pieces, whole to the last character', async () => {
    const { bridge, calls } = phone({ save: { saved: true } });
    // Three-byte characters, so that a piece ends inside one.
    const text = `x${'写'.repeat(Math.ceil((PIECE_BYTES * 2.5) / 3))}終`;
    expect(await createShell(bridge).save('big.json', new Blob([text]))).toBe('saved');
    const pieces = calls.filter(([m]) => m === 'write').map(([, o]) => o as { first: boolean; text: string });
    expect(pieces.map((p) => p.first)).toEqual([true, false, false]);
    expect(pieces.map((p) => p.text).join('') === text).toBe(true);
    expect(calls.at(-1)).toEqual(['save', { name: 'big.json' }]);
  });

  it('does not offer a file of which a piece was lost', async () => {
    const { bridge, calls } = phone({ write: new Error('disk full') });
    expect(await createShell(bridge).save('a.json', new Blob(['text']))).toBe('failed');
    expect(calls.map(([m]) => m)).toEqual(['write']);
  });

  it('passes on what it was asked', async () => {
    const { bridge, calls } = phone();
    const shell = createShell(bridge);
    await shell.done('0B9A');
    await shell.clear();
    await shell.save('a.json', new Blob(['text']));
    shell.tap('success');
    expect(calls).toEqual([['done', { id: '0B9A' }], ['clear', {}], ['write', { name: 'a.json', first: true, text: 'text' }], ['save', { name: 'a.json' }], ['tap', { kind: 'success' }]]);
  });

  it('a tap or a "done" that fails disturbs nobody; "delete everything" hears of it', async () => {
    const shell = createShell(phone({ tap: new Error('x'), done: new Error('x'), clear: new Error('x') }).bridge);
    expect(() => shell.tap('light')).not.toThrow();
    await expect(shell.done('1')).resolves.toBeUndefined();
    await expect(shell.clear()).rejects.toThrow('x');
  });

  it('hears of something shared until it stops listening', () => {
    const { bridge, share } = phone();
    const heard = vi.fn();
    const stop = createShell(bridge).onInbox(heard);
    share();
    stop();
    share();
    expect(heard).toHaveBeenCalledTimes(1);
  });
});

describe('in a browser', () => {
  it.each([['no bridge', undefined], ['a bridge that is not native', { isNativePlatform: () => false, nativePromise: () => Promise.reject(new Error('must not be called')), addListener: () => { throw new Error('must not be called'); } } as Bridge]])('%s: everything is a quiet no', async (_name, bridge) => {
    const shell = createShell(bridge);
    expect(shell.native).toBe(false);
    expect(await shell.inbox()).toEqual([]);
    expect(await shell.save('a', new Blob(['b']))).toBe('failed');
    await expect(shell.clear()).resolves.toBeUndefined();
    await expect(shell.done('1')).resolves.toBeUndefined();
    expect(() => shell.tap('light')).not.toThrow();
    expect(() => shell.onInbox(() => undefined)()).not.toThrow();
  });
});
