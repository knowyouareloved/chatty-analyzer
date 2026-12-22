import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { Connection } from './connection';
import { narrativeRecord } from './fixtures.test-util';
import { deleteNarrative, getNarrative, saveNarrative } from './narratives';

describe('stored narrative', () => {
  it('reads back the report, what was withheld, and the request it rests on', async () => {
    const c = new Connection(new IDBFactory());
    const record = narrativeRecord('one', { rejected: [{ section: 'rhythm', index: 0, reason: 'stat-wrong' }] });
    await saveNarrative(c, record);
    expect(await getNarrative(c, 'one')).toEqual(record);
    expect(await getNarrative(c, 'two')).toBeUndefined();
    await c.close();
  });

  it('keeps one report per chat: writing again replaces it', async () => {
    const c = new Connection(new IDBFactory());
    await saveNarrative(c, narrativeRecord('one'));
    await saveNarrative(c, narrativeRecord('one', { createdAt: 9, model: 'another' }));
    expect((await getNarrative(c, 'one'))!.model).toBe('another');
    await c.close();
  });

  it('deletes the report and nothing else', async () => {
    const c = new Connection(new IDBFactory());
    await saveNarrative(c, narrativeRecord('one'));
    await saveNarrative(c, narrativeRecord('two'));
    await deleteNarrative(c, 'one');
    expect(await getNarrative(c, 'one')).toBeUndefined();
    expect(await getNarrative(c, 'two')).toBeDefined();
    await c.close();
  });
});
