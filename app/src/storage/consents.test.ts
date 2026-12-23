import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { Connection } from './connection';
import { consentCovers, deleteConsent, getConsent, listConsents, saveConsent } from './consents';
import type { ConsentRecord } from './records';

const consent = (chatId: string, over: Partial<ConsentRecord> = {}): ConsentRecord => ({
  chatId,
  agreedAt: 10,
  sendNames: false,
  request: '{"v":1}',
  ...over,
});

describe('stored consent', () => {
  it('reads back exactly what was agreed', async () => {
    const c = new Connection(new IDBFactory());
    await saveConsent(c, consent('one'));
    expect(await getConsent(c, 'one')).toEqual(consent('one'));
    expect(await getConsent(c, 'two')).toBeUndefined();
    await c.close();
  });

  it('keeps one agreement per chat: agreeing again replaces the earlier one', async () => {
    const c = new Connection(new IDBFactory());
    await saveConsent(c, consent('one'));
    await saveConsent(c, consent('one', { agreedAt: 20, sendNames: true, request: '{"v":1,"names":{}}' }));
    expect(await listConsents(c)).toEqual([consent('one', { agreedAt: 20, sendNames: true, request: '{"v":1,"names":{}}' })]);
    await c.close();
  });

  it('lists agreements oldest first', async () => {
    const c = new Connection(new IDBFactory());
    await saveConsent(c, consent('b', { agreedAt: 30 }));
    await saveConsent(c, consent('a', { agreedAt: 50 }));
    await saveConsent(c, consent('c', { agreedAt: 10 }));
    expect((await listConsents(c)).map((r) => r.chatId)).toEqual(['c', 'b', 'a']);
    await c.close();
  });

  it('withdraws one chat and leaves the others', async () => {
    const c = new Connection(new IDBFactory());
    await saveConsent(c, consent('one'));
    await saveConsent(c, consent('two'));
    await deleteConsent(c, 'one');
    expect(await getConsent(c, 'one')).toBeUndefined();
    expect(await getConsent(c, 'two')).toEqual(consent('two'));
    await deleteConsent(c, 'never-there');
    await c.close();
  });
});

describe('consentCovers', () => {
  it('covers only the very text that was agreed to', () => {
    expect(consentCovers(consent('one', { to: 'a' }), '{"v":1}', 'a')).toBe(true);
    expect(consentCovers(consent('one', { to: 'a' }), '{"v":1}', 'b')).toBe(false);
    expect(consentCovers(consent('one'), '{"v":1}', 'a')).toBe(false);
    expect(consentCovers(consent('one', { to: 'a' }), '{"v":1 }', 'a')).toBe(false);
    expect(consentCovers(undefined, '{"v":1}', 'a')).toBe(false);
  });
});
