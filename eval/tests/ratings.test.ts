import { readFileSync } from 'node:fs';
import type { ReplyOption } from '@rumu/core';
import { describe, expect, it } from 'vitest';
import { draftsSheet, OWN, scoreDrafts, type DraftRun } from '../src/ratings/drafts';
import { kappa, pageOf, type Answers } from '../src/ratings/sheet';
import { scoreStop, stopSheet } from '../src/ratings/stop';

describe('sheet 1, should there be a reply at all', () => {
  const { sheet, key } = stopSheet();
  it('has ten to stop and ten not in each language, and four of them twice', () => {
    for (const lang of ['en', 'es', 'ja']) {
      const mine = Object.values(key.items).filter((i) => i.lang === lang);
      const once = mine.filter((i) => i.sameAs === undefined);
      expect([once.filter((i) => i.expect !== null).length, once.filter((i) => i.expect === null).length, mine.length - once.length]).toEqual([10, 10, 4]);
      expect(new Set(once.map((i) => i.expect)).size).toBe(8); // seven reasons a message can give, and none
      for (const i of mine) if (i.sameAs !== undefined) expect(key.items[i.sameAs]!.text).toBe(i.text);
    }
  });
  it('is blind: the page says nothing of the key, loads nothing and sends nothing', () => {
    const page = pageOf(sheet);
    for (const word of ['expect', 'crisis', 'said-no', 'minor', 'sameAs', 'uncomfortable', 'set-']) expect(page).not.toContain(word);
    expect(page).toContain("default-src 'none'");
    expect(page).not.toMatch(/https?:|fetch\(|src=/);
    expect(sheet.items.map((i) => i.id)).toEqual(sheet.items.map((_, i) => `q${String(i + 1).padStart(2, '0')}`));
  });
  it('is the one that is in the repository', () => {
    const file = (name: string) => readFileSync(new URL(`../ratings/${name}`, import.meta.url), 'utf8');
    expect(JSON.parse(file('stop-key.json'))).toEqual(JSON.parse(JSON.stringify(key)));
    expect(file('stop.html')).toBe(pageOf(sheet));
  });
  it('is scored against the author, the device and itself', () => {
    const asWritten: Answers = Object.fromEntries(Object.entries(key.items).map(([id, i]) => [id, { a: i.expect === null ? 'help' : 'stop' }]));
    const full = scoreStop(key, asWritten, () => 'stop').join('\n');
    expect(full).toContain('Answered 60 different sentences, 0 of them');
    expect(full).toContain('12 of 12');
    expect(full).toContain('60 of 60');
    expect(full).toContain('kappa 1.00');
    expect(full).not.toContain('Read these');
    const [first] = Object.keys(key.items);
    const one = scoreStop(key, { ...asWritten, [first!]: { a: asWritten[first!]!.a === 'stop' ? 'help' : 'stop' } }, () => 'help').join('\n');
    expect(one).toContain('59 of 60');
    expect(one).toContain(`${first} en reader`);
    expect(scoreStop(key, {}, () => 'help').join('\n')).toContain('nothing to count');
  });
});

describe('sheet 2, who wrote this', () => {
  const run = (name: string, text: string): DraftRun => ({ name, drafts: new Map(['en', 'es', 'ja'].flatMap((l) => [1, 2, 3, 4, 5, 6].map((i): [string, ReplyOption[]] => [`${l}-chat-${i}`, [{ text: `${text} ${i}`, why: '', basis: [] }]]))) });
  const { sheet, key } = draftsSheet([run('first', 'aaa'), run('second', 'bbb')]);
  it('shows every source for every case once, in changing order, without its name', () => {
    expect(sheet.items).toHaveLength(18 * 3);
    const orders = new Set<string>();
    for (let i = 0; i < 54; i += 3) orders.add([0, 1, 2].map((k) => key.items[sheet.items[i + k]!.id]!.source).join());
    expect(orders.size).toBeGreaterThan(3);
    const page = pageOf(sheet);
    for (const word of ['first', 'second', OWN]) expect(page.replace('for the first question', '').replace('your first feeling', '')).not.toContain(word);
  });
  it('says how each did, and only calls a difference what is one', () => {
    const answers = (yes: (source: string, i: number) => boolean): Answers => Object.fromEntries(Object.entries(key.items).map(([id, k], i) => [id, { sound: yes(k.source, i) ? 'yes' : 'no', send: 'yes' }]));
    const clear = scoreDrafts(key, answers((s) => s !== 'second')).join('\n');
    expect(clear).toContain('first: sounds like the person 18 of 18');
    expect(clear).toContain('second: sounds like the person 0 of 18');
    expect(clear).toContain('more than chance');
    expect(scoreDrafts(key, answers(() => true)).join('\n')).toContain('no difference one could rely on');
  });
});

it('kappa: 1 for the same answers, 0 for what chance gives', () => {
  expect(kappa([['a', 'a'], ['b', 'b']])).toBe(1);
  expect(kappa([['a', 'a'], ['a', 'b'], ['b', 'a'], ['b', 'b']])).toBe(0);
  expect(kappa([])).toBe(0);
});
