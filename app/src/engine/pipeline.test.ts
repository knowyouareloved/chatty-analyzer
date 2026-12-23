import { describe, expect, it } from 'vitest';
import { ExportError } from '../core';
import { unpack } from './compact';
import { handleRequest, runAnalyze, runImport, runPrepare } from './pipeline';
import { MAX_INPUT_BYTES, MAX_ZIP_BYTES, type EngineEvent, type ImportInput, type ImportRequest } from './protocol';
import { bytesOf, CHAT_TEXT, chatIn, standInCore } from './stand-in-core.test-util';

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
    const result = chatIn(await runImport(standInCore, importText(CHAT_TEXT), emit));
    expect(events.map((e) => (e.type === 'progress' ? `${e.stage} ${e.step}/${e.steps}` : e.type))).toEqual([
      'reading 1/3',
      'parsing 2/3',
      'counting 3/3',
    ]);
    expect(events.at(-1)).toMatchObject({ stage: 'counting', messages: 3 });
    expect(result.stats.totals.messages).toBe(3);
    expect(result.flags).toEqual([]);
    expect(result.text).toBeUndefined();
    expect(result.participants).toEqual([
      { name: 'Maya Ortiz', count: 2 },
      { name: 'Leo Brandt', count: 1 },
    ]);
    expect(unpack(result.messages).map((m) => m.text)).toEqual(['hiii', 'ya', 'pasta?']);
    expect(result.entryName).toBe('pasted');
  });

  it('opens a file through the core and keeps the entry name', async () => {
    const zip = new Uint8Array([0x50, 0x4b, ...bytesOf(CHAT_TEXT)]);
    const result = chatIn(await runImport(
      standInCore,
      { type: 'import', id: 1, input: { kind: 'file', name: 'WhatsApp Chat.zip', bytes: zip } },
      () => undefined,
    ));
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

  it('fails with group, and says how many, when more than two people wrote', async () => {
    const { events, emit } = collect();
    await handleRequest(standInCore, importText(CHAT_TEXT + '\n2025-01-11T10:00:00|Third Person|hey'), emit);
    expect(events.at(-1)).toMatchObject({ type: 'failed', error: { code: 'group', people: 3 } });
  });

  it('fails with empty for an empty file or blank text', async () => {
    const a = collect();
    await handleRequest(standInCore, { type: 'import', id: 1, input: { kind: 'file', name: 'a.txt', bytes: new Uint8Array() } }, a.emit);
    expect(a.events.at(-1)).toMatchObject({ type: 'failed', error: { code: 'empty' } });
    const b = collect();
    await handleRequest(standInCore, importText('  \n\n '), b.emit);
    expect(b.events.at(-1)).toMatchObject({ type: 'failed', error: { code: 'empty' } });
  });

  it.each([
    ['empty', 'empty'],
    ['zip-no-text', 'zip-without-chat'],
    ['not-text', 'no-messages'],
    ['zip-unreadable', 'unreadable-file'],
    ['needs-json', 'needs-json'],
  ] as const)('maps the core export error %s to %s', async (coreCode, code) => {
    const core = {
      ...standInCore,
      openExport: () => {
        throw new ExportError(coreCode, 'from the core');
      },
    };
    const { events, emit } = collect();
    await handleRequest(core, { type: 'import', id: 1, input: { kind: 'file', name: 'x.zip', bytes: bytesOf('PK') } }, emit);
    expect(events.at(-1)).toMatchObject({ type: 'failed', error: { code } });
  });

  it('keeps the chat text only when the date order could not be decided', async () => {
    const undecided = { ...standInCore, parseChat: (t: string) => ({ ...standInCore.parseChat(t), dateOrderDecided: false }) };
    const result = chatIn(await runImport(undecided, importText(CHAT_TEXT), () => undefined));
    expect(result.text).toBe(CHAT_TEXT);
  });

  it('passes a corrected date order on to the parser', async () => {
    let seen: unknown;
    const spy = { ...standInCore, parseChat: (t: string, o?: { dateOrder?: 'dmy' | 'mdy' }) => { seen = o; return standInCore.parseChat(t); } };
    await runImport(spy, { ...importText(CHAT_TEXT), dateOrder: 'mdy' }, () => undefined);
    expect(seen).toEqual({ dateOrder: 'mdy' });
  });

  it('refuses input over the size limit before handing it to the core', async () => {
    const { events, emit } = collect();
    const huge = (name: string, byteLength: number) => handleRequest(standInCore, { type: 'import', id: 1, input: { kind: 'file', name, bytes: { byteLength } as Uint8Array } }, emit);
    const blob = (name: string, size: number) => handleRequest(standInCore, { type: 'import', id: 1, input: { kind: 'blob', name, blob: { size, arrayBuffer: () => { throw new Error('read'); } } as unknown as Blob } }, emit);
    for (const give of [huge, blob]) {
      for (const [name, bytes] of [['chat.txt', MAX_INPUT_BYTES + 1], ['result.json', MAX_INPUT_BYTES + 1], ['Backup.ZIP', MAX_ZIP_BYTES + 1]] as const) {
        await give(name, bytes);
        expect(events.at(-1), name).toMatchObject({ type: 'failed', error: { code: 'too-large' } });
      }
    }
    // A zip may be larger than a text: this one gets as far as being read.
    await blob('photos.zip', MAX_INPUT_BYTES + 1);
    expect(events.at(-1)).toMatchObject({ type: 'failed', error: { code: 'unreadable-file' } });
  });

  it('reads a file from its handle, and gives the same as from its bytes', async () => {
    const bytes = bytesOf(CHAT_TEXT);
    const blob = { size: bytes.length, arrayBuffer: async () => bytes.slice().buffer } as unknown as Blob;
    const from = (input: ImportInput) => runImport(standInCore, { type: 'import', id: 1, input }, () => undefined);
    expect(await from({ kind: 'blob', name: 'a.txt', blob })).toEqual(await from({ kind: 'file', name: 'a.txt', bytes }));
    await expect(from({ kind: 'blob', name: 'a.txt', blob: { size: 0 } as Blob })).rejects.toMatchObject({ code: 'empty' });
  });
});

describe('analyze pipeline', () => {
  it('computes stats with "me" second and finds flags', async () => {
    const imported = chatIn(await runImport(standInCore, importText(CHAT_TEXT + '\n2025-01-11T09:01:00|Leo Brandt|FLAG'), () => undefined));
    const { events, emit } = collect();
    const result = await runAnalyze(
      standInCore,
      { type: 'analyze', id: 2, messages: imported.messages, me: 'Maya Ortiz' },
      emit,
    );
    expect(events.map((e) => (e.type === 'progress' ? e.stage : e.type))).toEqual(['counting']);
    expect(result.stats.people).toEqual({ A: 'Leo Brandt', B: 'Maya Ortiz' });
    expect(result.flags).toEqual([
      { flag: 'control', count: 1, firstIso: '2025-01-11T09:01:00', lastIso: '2025-01-11T09:01:00' },
    ]);
  });

  it('leaves the order to the core when the user skipped "which one is you"', async () => {
    const imported = chatIn(await runImport(standInCore, importText(CHAT_TEXT), () => undefined));
    const result = await runAnalyze(standInCore, { type: 'analyze', id: 2, messages: imported.messages, me: null }, () => undefined);
    expect(result.stats.people).toEqual({ A: 'Maya Ortiz', B: 'Leo Brandt' });
    expect(result.flags).toEqual([]);
  });
});

describe('prepare pipeline', () => {
  async function imported() {
    const { emit } = collect();
    const result = chatIn(await runImport(standInCore, importText(CHAT_TEXT), emit));
    const { stats } = await runAnalyze(standInCore, { type: 'analyze', id: 2, messages: result.messages, me: 'Leo Brandt' }, emit);
    return { messages: result.messages, stats };
  }

  it('hands the unpacked messages, the stats and the choices to the core, and returns its request', async () => {
    const { messages, stats } = await imported();
    const seen: unknown[] = [];
    const core = {
      ...standInCore,
      buildNarrativeRequest: (...args: Parameters<typeof standInCore.buildNarrativeRequest>) => {
        seen.push(args);
        return standInCore.buildNarrativeRequest(...args);
      },
    };
    const { request } = runPrepare(core, { type: 'prepare', id: 3, messages, stats, me: 'Leo Brandt', lang: 'ja', sendNames: false });
    expect(seen).toEqual([[unpack(messages), stats, { me: 'Leo Brandt', lang: 'ja', sendNames: false }]]);
    expect(request.v).toBe(1);
    expect(request.lang).toBe('ja');
    expect(request.names).toEqual({ you: 'You', them: 'Them' });
  });

  it('answers a prepare request with one prepared event', async () => {
    const { messages, stats } = await imported();
    const { events, emit } = collect();
    await handleRequest(standInCore, { type: 'prepare', id: 9, messages, stats, me: 'Leo Brandt', lang: 'en', sendNames: true }, emit);
    expect(events.map((e) => e.type)).toEqual(['prepared']);
    expect(events[0]).toMatchObject({ id: 9, result: { request: { names: { you: 'Leo Brandt', them: 'Maya Ortiz' } } } });
  });

  it('reports a core that throws as a failure, not a throw', async () => {
    const { messages, stats } = await imported();
    const { events, emit } = collect();
    const core = { ...standInCore, buildNarrativeRequest: () => { throw new Error('boom'); } };
    await handleRequest(core, { type: 'prepare', id: 9, messages, stats, me: 'Leo Brandt', lang: 'en', sendNames: false }, emit);
    expect(events).toEqual([{ type: 'failed', id: 9, error: { code: 'unknown', detail: 'Error: boom' } }]);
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
    const broken = { ...standInCore, findSafetyFlags: () => { throw new TypeError('x is undefined'); } };
    const imported = chatIn(await runImport(standInCore, importText(CHAT_TEXT), () => undefined));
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
