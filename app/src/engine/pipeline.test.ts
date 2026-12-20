import { describe, expect, it } from 'vitest';
import { unpack } from './compact';
import { handleRequest, runAnalyze, runImport } from './pipeline';
import { MAX_INPUT_BYTES, type EngineEvent, type ImportRequest } from './protocol';
import { bytesOf, CHAT_TEXT, standInCore } from './stand-in-core.test-util';

const importText = (text: string, id = 1): ImportRequest => ({
  type: 'import',
  id,
  input: { kind: 'text', name: 'pasted', text },
});

function collect() {
  const events: EngineEvent[] = [];
  return { events, emit: (e: EngineEvent) => void events.push(e) };
}

describe('import pipeline', () => {
  it('reads, parses and lists the people, reporting each stage in order', async () => {
    const { events, emit } = collect();
    const result = await runImport(standInCore, importText(CHAT_TEXT), emit);
    expect(events.map((e) => (e.type === 'progress' ? `${e.stage} ${e.step}/${e.steps}` : e.type))).toEqual([
      'reading 1/3',
      'parsing 2/3',
      'people 3/3',
    ]);
    expect(result.participants).toEqual([
      { name: 'Maya Ortiz', count: 2 },
      { name: 'Leo Brandt', count: 1 },
    ]);
    expect(unpack(result.messages).map((m) => m.text)).toEqual(['hiii', 'ya', 'pasta?']);
    expect(result.entryName).toBe('pasted');
  });

  it('opens a file through the core and keeps the entry name', async () => {
    const zip = new Uint8Array([0x50, 0x4b, ...bytesOf(CHAT_TEXT)]);
    const result = await runImport(
      standInCore,
      { type: 'import', id: 1, input: { kind: 'file', name: 'WhatsApp Chat.zip', bytes: zip } },
      () => undefined,
    );
    expect(result.entryName).toBe('_chat.txt');
    expect(result.messages.ts).toHaveLength(3);
  });

  it('fails with unreadable-file when the core cannot open the file', async () => {
    const { events, emit } = collect();
    await handleRequest(
      standInCore,
      { type: 'import', id: 7, input: { kind: 'file', name: 'holiday.zip', bytes: bytesOf('JPEG') } },
      emit,
    );
    expect(events.at(-1)).toMatchObject({ type: 'failed', id: 7, error: { code: 'unreadable-file' } });
  });

  it('fails with no-messages when nothing in the text is a chat', async () => {
    const { events, emit } = collect();
    await handleRequest(standInCore, importText('Dear diary,\ntoday was fine.'), emit);
    expect(events.at(-1)).toMatchObject({ type: 'failed', error: { code: 'no-messages' } });
  });

  it('fails with one-person when only one person wrote', async () => {
    const { events, emit } = collect();
    await handleRequest(standInCore, importText('2025-01-10T11:11:00|Maya Ortiz|hello?'), emit);
    expect(events.at(-1)).toMatchObject({ type: 'failed', error: { code: 'one-person' } });
  });

  it('refuses input over the size limit before handing it to the core', async () => {
    const { events, emit } = collect();
    const huge = { byteLength: MAX_INPUT_BYTES + 1 } as Uint8Array;
    await handleRequest(
      standInCore,
      { type: 'import', id: 1, input: { kind: 'file', name: 'backup.zip', bytes: huge } },
      emit,
    );
    expect(events.at(-1)).toMatchObject({ type: 'failed', error: { code: 'too-large' } });
  });
});

describe('analyze pipeline', () => {
  it('computes stats with "me" second and finds flags', async () => {
    const imported = await runImport(standInCore, importText(CHAT_TEXT + '\n2025-01-11T09:01:00|Leo Brandt|FLAG'), () => undefined);
    const { events, emit } = collect();
    const result = await runAnalyze(
      standInCore,
      { type: 'analyze', id: 2, messages: imported.messages, me: 'Maya Ortiz' },
      emit,
    );
    expect(events.map((e) => (e.type === 'progress' ? e.stage : e.type))).toEqual(['counting', 'flags']);
    expect(result.stats.people).toEqual({ A: 'Leo Brandt', B: 'Maya Ortiz' });
    expect(result.flags).toEqual([
      { flag: 'control', count: 1, firstIso: '2025-01-11T09:01:00', lastIso: '2025-01-11T09:01:00' },
    ]);
  });

  it('leaves the order to the core when the user skipped "which one is you"', async () => {
    const imported = await runImport(standInCore, importText(CHAT_TEXT), () => undefined);
    const result = await runAnalyze(standInCore, { type: 'analyze', id: 2, messages: imported.messages, me: null }, () => undefined);
    expect(result.stats.people).toEqual({ A: 'Maya Ortiz', B: 'Leo Brandt' });
    expect(result.flags).toEqual([]);
  });
});

describe('handleRequest', () => {
  it('ends every request with exactly one result or failure, never a throw', async () => {
    const { events, emit } = collect();
    await handleRequest(standInCore, importText(CHAT_TEXT, 3), emit);
    const finals = events.filter((e) => e.type === 'imported' || e.type === 'failed');
    expect(finals).toHaveLength(1);
    expect(finals[0]).toMatchObject({ type: 'imported', id: 3 });
  });

  it('reports an unexpected core error as unknown with the detail kept', async () => {
    const broken = { ...standInCore, computeStats: () => { throw new TypeError('x is undefined'); } };
    const imported = await runImport(standInCore, importText(CHAT_TEXT), () => undefined);
    const { events, emit } = collect();
    await handleRequest(broken, { type: 'analyze', id: 4, messages: imported.messages, me: null }, emit);
    expect(events.at(-1)).toEqual({ type: 'failed', id: 4, error: { code: 'unknown', detail: 'TypeError: x is undefined' } });
  });

  it('awaits the pause between stages so a host can paint', async () => {
    let pauses = 0;
    await handleRequest(standInCore, importText(CHAT_TEXT), () => undefined, async () => void pauses++);
    expect(pauses).toBe(3);
  });
});
