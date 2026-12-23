import { expect, it } from 'vitest';
import { buildExcerpts, computeStats, findSafetyFlags, mergeChats, openExport, prepareReply, type Message } from '../src/index';
import { bigWhatsAppChat } from './chat';

// Benchmark (#99): the chat of ten years. Everything the app does with a chat, at 100,000 and
// at 500,000 messages, nearly all of them different. Prints the table of core/README.md. The
// ceilings only make a quadratic step fail loudly.
const gc = (globalThis as { gc?: () => void }).gc;
const heapMb = (): number => { gc?.(); return process.memoryUsage().heapUsed / 1048576; };

it.each([100_000, 500_000])('%i messages', (count) => {
  let bytes: Uint8Array | null = new TextEncoder().encode(bigWhatsAppChat(count, 7, true));
  const size = bytes.length / 1048576;
  const rows: [string, number][] = [];
  const time = <T>(name: string, fn: () => T): T => { const t = performance.now(); const v = fn(); rows.push([name, performance.now() - t]); return v; };
  openExport(bytes.slice(0, 300_000), 'warm.txt');
  const before = heapMb();
  const messages: Message[] = time('open and parse', () => openExport(bytes!, 'chat.txt', { maxTextBytes: 1 << 28 }).parsed!.messages);
  bytes = null;
  const held = heapMb() - before;
  time('statistics, flags, excerpts', () => { const s = computeStats(messages, { me: 'Leo Brandt' }); findSafetyFlags(messages); buildExcerpts(messages, s); });
  const reply = (incoming: string) => prepareReply({ messages, me: 'Leo Brandt' }, { incoming, vibe: 'warm', lang: 'en' });
  time('the first reply (coach, style, evidence, moments)', () => reply('i keep thinking about the museum'));
  time('every reply after it', () => reply('how was the bakery'));
  time('the same chat exported again, merged', () => expect(mergeChats(messages.slice(0, count - 500), messages)).toMatchObject({ added: 500 }));
  expect(messages.length).toBe(count);
  process.stdout.write(`\n${count.toLocaleString('en')} messages, ${size.toFixed(0)} MB of text, ${held.toFixed(0)} MB held\n${rows.map(([n, ms]) => `  ${n.padEnd(52)}${(ms / 1000).toFixed(1)} s`).join('\n')}\n`);
  for (const [name, ms] of rows) expect(ms, name).toBeLessThan(count / 5);
}, 600_000);
