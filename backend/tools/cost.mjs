// What one use costs, worked out from the requests the Worker would really send: the core
// builds them from the repository's fictional chats, in three languages, and this measures them.
//
//   npm run cost -w backend                                    tokens only
//   npm run cost -w backend -- --in 2 --out 10 --budget 1      and money, at your prices
//   npm run cost -w backend -- --write                         renew the table in docs/BACKEND.md
//
// Prices are dollars per million tokens, from the provider's price list. None is written here:
// they change, and a wrong one would look like a fact.
import '../dev/load-core.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const { buildNarrativeRequest, computeStats, parseChat, participants, prepareReply } = await import('@rumu/core');
const { FAKES } = await import('../dev/fakes.mjs');
const { DEFAULTS } = await import('../src/config.ts');
const { PREPARE } = await import('../src/jobs.ts');
const { buildModelCall } = await import('../src/upstream.ts');

/** Bytes of text for one token. We have no tokenizer of the provider's here, so this is a range:
 *  plain English is near the first, JSON full of numbers and Japanese near the second. */
export const BYTES_PER_TOKEN = { low: 4, high: 2.5 };
/** Pixels for one token of a picture, from memory (verify). */
export const PIXELS_PER_TOKEN = 750;
/** A phone's screenshot as the app sends it: the long side cut to 1,568. */
const SCREENSHOT = { width: 723, height: 1568 };

const root = new URL('../../', import.meta.url);
const CHATS = ['reference/examples/sample_chat.txt', 'core/tests/golden/chats/spanish.txt', 'core/tests/golden/chats/safety-flags.txt', 'core/tests/fixtures/line-ja.txt'];
const INCOMING = ['how did the exam go?? tell me everything', 'qué tal el examen? cuéntame', '試験どうだった？教えて'];
/** @type {('en' | 'es' | 'ja')[]} */
const LANGS = ['en', 'es', 'ja'];

const bytes = (/** @type {unknown} */ v) => Buffer.byteLength(typeof v === 'string' ? v : JSON.stringify(v));

/** One use of one job: bytes that go in, and the bytes of an honest fake's answer.
 *  @typedef {{ input: number, answer: number }} Use */

/** @param {'narrative' | 'replies'} job @param {object} request @returns {Use} */
function use(job, request) {
  const { question } = PREPARE[job](JSON.parse(JSON.stringify(request)));
  const { body } = buildModelCall(question, { maxOutputTokens: 1, effort: '' }, { model: 'm', apiKey: '', apiVersion: '' });
  return { input: bytes(body), answer: bytes(FAKES[job].answer(request, 'ok')) };
}

/** Every measured use. @returns {Record<string, Use[]>} */
export function measure() {
  /** @type {Record<string, Use[]>} */
  const uses = { narrative: [], 'replies, no chat': [], 'replies, with a chat': [] };
  for (const incoming of INCOMING) {
    for (const lang of LANGS) {
      const { request } = prepareReply(null, { incoming, vibe: 'usual', lang });
      if (request) uses['replies, no chat']?.push(use('replies', request));
    }
  }
  for (const path of CHATS) {
    const { messages } = parseChat(readFileSync(new URL(path, root), 'utf8'));
    const me = participants(messages)[0]?.name ?? '';
    const stats = computeStats(messages, { me });
    for (const lang of LANGS) {
      uses.narrative?.push(use('narrative', buildNarrativeRequest(messages, stats, { me, lang, sendNames: false })));
      for (const incoming of INCOMING) {
        const { request } = prepareReply({ messages, me }, { incoming, vibe: 'usual', lang });
        if (request) uses['replies, with a chat']?.push(use('replies', request));
      }
    }
  }
  return uses;
}

const median = (/** @type {number[]} */ list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? 0;
const round = (/** @type {number} */ n) => Math.ceil(n / 50) * 50;

/** @typedef {{ name: string, n: number, bytes: number, most: number, input: [number, number], output: [number, number, number] }} Row */

/** @type {Row[] | undefined} */
let known;

/** Tokens per use: a low and a high guess, and the most that is ever paid for.
 *  @returns {Row[]} */
export function rows() {
  if (known) return known;
  const limit = (/** @type {'NARRATIVE' | 'REPLIES' | 'SCREENSHOT'} */ job) => Number(DEFAULTS[`${job}_MAX_OUTPUT_TOKENS`]);
  /** @type {Row[]} */
  const out = Object.entries(measure()).map(([name, uses]) => {
    const size = median(uses.map((u) => u.input));
    const most = limit(name === 'narrative' ? 'NARRATIVE' : 'REPLIES');
    return {
      name, n: uses.length, bytes: size, most: Math.max(...uses.map((u) => u.input)),
      input: [round(size / BYTES_PER_TOKEN.low), round(size / BYTES_PER_TOKEN.high)],
      output: [round(median(uses.map((u) => u.answer)) / BYTES_PER_TOKEN.low), most / 2, most],
    };
  });
  const { question } = readingQuestion();
  const text = bytes(question.system) + bytes(question.content) + bytes(question.schema);
  const picture = Math.ceil((SCREENSHOT.width * SCREENSHOT.height) / PIXELS_PER_TOKEN);
  const most = limit('SCREENSHOT');
  out.push({
    name: 'screenshot', n: 1, bytes: text, most: text,
    input: [round(text / BYTES_PER_TOKEN.low + picture), round(text / BYTES_PER_TOKEN.high + picture)],
    output: [round(bytes(FAKES.screenshot.answer(null, 'ok')) / BYTES_PER_TOKEN.low), most / 2, most],
  });
  known = out;
  return out;
}

/** The question about a picture, with the smallest picture that passes: its text is what counts. */
function readingQuestion() {
  const header = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 32, 0, 0, 0, 32, 8, 2, 0, 0, 0, 0, 0, 0, 0];
  return PREPARE.screenshot({ v: 1, image: { type: 'image/png', data: Buffer.from(header).toString('base64') } });
}

const n = (/** @type {number} */ x) => x.toLocaleString('en-US');

/** The table for docs/BACKEND.md. */
export function table() {
  return [
    '| One use | Measured on | Text sent, bytes (median, most) | Input tokens, low to high | Output tokens, low / high / limit |',
    '| --- | --- | --- | --- | --- |',
    ...rows().map((r) => `| ${r.name} | ${r.n} request${r.n === 1 ? '' : 's'} | ${n(r.bytes)}, ${n(r.most)} | ${r.input.map(n).join(' to ')} | ${r.output.map(n).join(' / ')} |`),
  ].join('\n');
}

const DOC = new URL('docs/BACKEND.md', root);
const MARKS = /(<!-- cost table: npm run cost -w backend -- --write -->\n)[\s\S]*?(<!-- end -->)/;

function main() {
  const { values } = parseArgs({ options: { in: { type: 'string' }, out: { type: 'string' }, budget: { type: 'string', default: DEFAULTS.DAILY_BUDGET_USD }, write: { type: 'boolean', default: false } } });
  if (values.write) {
    writeFileSync(DOC, readFileSync(DOC, 'utf8').replace(MARKS, (_, a, b) => `${a}${table()}\n${b}`));
    return console.log('docs/BACKEND.md: table written');
  }
  console.log(table());
  if (values.in === undefined || values.out === undefined) return console.log('\nAdd --in and --out (dollars per million tokens) to see money.');
  const [priceIn, priceOut, budget] = [Number(values.in), Number(values.out), Number(values.budget)];
  if (![priceIn, priceOut, budget].every((x) => x > 0)) throw new Error('--in, --out and --budget must be numbers above zero, written like 3 or 0.8');
  console.log(`\nAt $${priceIn} in and $${priceOut} out, and $${budget} a day:`);
  for (const r of rows()) {
    const cost = (/** @type {number} */ i, /** @type {number} */ o) => (i * priceIn + o * priceOut) / 1_000_000;
    const low = cost(r.input[0], r.output[0]);
    const high = cost(r.input[1], r.output[1]);
    console.log(`  ${r.name.padEnd(22)} ${(low * 100).toFixed(2)} to ${(high * 100).toFixed(2)} cents, never more than ${(cost(r.most / 2, r.output[2]) * 100).toFixed(1)}; ${Math.floor(budget / high)} to ${Math.floor(budget / low)} a day if nothing else is asked`);
  }
  return undefined;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
