import { expect, it } from 'vitest';
import { buildExcerpts, computeStats, findSafetyFlags, parseChat, participants } from '../src/index';
import { bigLineChat, bigWhatsAppChat } from './chat';

// Benchmark (#12): what the app's worker does for one import, on a 100,000-message chat.
// Prints a small table; the only assertions are generous ceilings so a quadratic regression
// fails loudly instead of quietly taking a minute.
const COUNT = 100_000;
const gc = (globalThis as { gc?: () => void }).gc;
const heapMb = (): number => {
  gc?.();
  return process.memoryUsage().heapUsed / 1048576;
};

function measure<T>(fn: () => T): { ms: number; value: T } {
  const t = performance.now();
  const value = fn();
  return { ms: performance.now() - t, value };
}

function run(name: string, text: string): number {
  // One warm-up pass on a slice so the first timing is not all compilation.
  parseChat(text.slice(0, 200_000));
  const before = heapMb();
  const parse = measure(() => parseChat(text));
  const messages = parse.value.messages;
  const people = measure(() => participants(messages));
  const stats = measure(() => computeStats(messages));
  const flags = measure(() => findSafetyFlags(messages));
  const excerpts = measure(() => buildExcerpts(messages, stats.value));
  const after = heapMb();
  const total = parse.ms + people.ms + stats.ms + flags.ms;
  const row = (label: string, ms: number): string => `  ${label.padEnd(22)}${ms.toFixed(0).padStart(7)} ms`;
  console.log([
    '',
    `${name}: ${messages.length.toLocaleString('en')} messages, ${(text.length / 1048576).toFixed(1)} MB of text, source ${parse.value.source}`,
    row('parseChat', parse.ms),
    row('participants', people.ms),
    row('computeStats', stats.ms),
    row('findSafetyFlags', flags.ms),
    row('import total', total),
    row('buildExcerpts (later)', excerpts.ms),
    `  ${'heap kept'.padEnd(22)}${(after - before).toFixed(0).padStart(7)} MB  (messages + stats + excerpts, after gc${gc ? '' : ' unavailable'})`,
    `  ${'per message'.padEnd(22)}${((total * 1000) / messages.length).toFixed(1).padStart(7)} µs`,
    '',
  ].join('\n'));
  expect(messages.length).toBeGreaterThan(COUNT * 0.9);
  return total;
}

it('WhatsApp: 100,000 messages, parse + stats', () => {
  expect(run('WhatsApp (English and Spanish)', bigWhatsAppChat(COUNT))).toBeLessThan(15_000);
});

it('LINE: 100,000 messages in Japanese, parse + stats with segmentation', () => {
  expect(run('LINE (Japanese)', bigLineChat(COUNT))).toBeLessThan(30_000);
});
