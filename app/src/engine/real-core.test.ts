// @vitest-environment node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { referenceStats } from '../core';
import { unpack } from './compact';
import { runAnalyze, runImport } from './pipeline';
import { realCore } from './real-core';
import { chatIn } from './stand-in-core.test-util';

// The app's own plumbing must not change a single number: what comes out of the pipeline
// (through the compact form and back) has to be the reference's JSON for the sample chat.

const examples = resolve(process.cwd(), '../reference/examples');
const sampleText = readFileSync(resolve(examples, 'sample_chat.txt'), 'utf8');
const reference = JSON.parse(readFileSync(resolve(examples, 'sample_stats.json'), 'utf8')) as unknown;

const importSample = async () =>
  chatIn(await runImport(realCore, { type: 'import', id: 1, input: { kind: 'text', name: 'sample_chat.txt', text: sampleText } }, () => undefined));

describe('the pipeline with the real core, on the sample chat', () => {
  it('finds the two people, most active first', async () => {
    const result = await importSample();
    expect(result.participants).toEqual([
      { name: 'Maya Ortiz', count: 6890 },
      { name: 'Leo Brandt', count: 4849 },
    ]);
    expect(result.source).toBe('whatsapp-ios');
    expect(result.dateOrderDecided).toBe(true);
    expect(result.text).toBeUndefined();
  });

  it('gives exactly the reference stats once "me" is Leo, after a round trip through the compact form', async () => {
    const imported = await importSample();
    const analyzed = await runAnalyze(
      realCore,
      { type: 'analyze', id: 2, messages: imported.messages, me: 'Leo Brandt' },
      () => undefined,
    );
    // `derived` is RUMU's addition; everything the Python reference defines is identical.
    expect(analyzed.stats.derived).toBeDefined();
    const same = referenceStats(analyzed.stats);
    expect(JSON.parse(JSON.stringify(same))).toEqual(reference);
    expect(JSON.stringify(same)).toBe(JSON.stringify(reference));
  });

  it('puts the other person second when "me" is Maya, with the same totals', async () => {
    const imported = await importSample();
    const analyzed = await runAnalyze(
      realCore,
      { type: 'analyze', id: 2, messages: imported.messages, me: 'Maya Ortiz' },
      () => undefined,
    );
    expect(analyzed.stats.people).toEqual({ A: 'Leo Brandt', B: 'Maya Ortiz' });
    expect(analyzed.stats.totals.messages).toBe(11739);
    expect(analyzed.stats.totals.text).toEqual({ A: 4696, B: 6695 });
  });

  it('rebuilds every iso string from the stored timestamp exactly', async () => {
    const parsed = realCore.parseChat(sampleText);
    const imported = await importSample();
    const back = unpack(imported.messages);
    expect(back).toHaveLength(parsed.messages.length);
    for (let i = 0; i < back.length; i += 97) expect(back[i]).toEqual(parsed.messages[i]);
    expect(back.at(-1)).toEqual(parsed.messages.at(-1));
  });

  it('reads a real export from a .txt file given as bytes', async () => {
    const bytes = new TextEncoder().encode(sampleText);
    const result = chatIn(await runImport(
      realCore,
      { type: 'import', id: 1, input: { kind: 'file', name: 'WhatsApp Chat.txt', bytes } },
      () => undefined,
    ));
    expect(result.messages.ts).toHaveLength(11739);
    expect(result.entryName).toBe('WhatsApp Chat.txt');
  });

  it('rejects a file that is not a chat with the right code', async () => {
    const events: unknown[] = [];
    const { handleRequest } = await import('./pipeline');
    await handleRequest(
      realCore,
      { type: 'import', id: 1, input: { kind: 'file', name: 'photo.jpg', bytes: new Uint8Array([0xff, 0xd8, 0, 0, 1, 2]) } },
      (e) => void events.push(e),
    );
    expect(events.at(-1)).toMatchObject({ type: 'failed', error: { code: 'no-messages' } });
  });
});

describe('the pipeline with the real core, on a zip that unpacks past the limit', () => {
  // Found in review: the 64 MB limit looked only at the picked file, so a zip under 1 MB
  // with hundreds of MB of text inside was unpacked and read in full.
  it('refuses it as too large', async () => {
    const { zipSync } = await import('fflate');
    const { MAX_INPUT_BYTES } = await import('./protocol');
    const big = new Uint8Array(MAX_INPUT_BYTES + 1).fill(97); // one byte over, all "a"
    const zip = zipSync({ '_chat.txt': big });
    expect(zip.byteLength).toBeLessThan(1_000_000);
    await expect(
      runImport(realCore, { type: 'import', id: 1, input: { kind: 'file', name: 'chat.zip', bytes: zip } }, () => undefined),
    ).rejects.toMatchObject({ code: 'too-large' });
  });
});
