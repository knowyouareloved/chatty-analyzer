// What Cloudflare runs: the handler with the real network, clock and log, and the Durable
// Object class that wrangler.toml binds as LEDGER.
import { consoleLog } from './log.ts';
import { createWorker, type Env } from './worker.ts';

export { Ledger } from './ledger.ts';

export default createWorker({
  // Wrapped: the runtime refuses its own fetch when it is called as a method of another object.
  fetcher: (input, init) => fetch(input, init),
  log: consoleLog,
  now: () => Date.now(),
}) satisfies ExportedHandler<Env>;
