// One question to the model from start to finish, the same for every route: ask the ledger,
// call the model once, settle the bill. The only place where money is spent.
import { networkOf } from './client.ts';
import type { Config } from './config.ts';
import { costOf } from './cost.ts';
import type { JobName } from './endpoints.ts';
import { ApiError } from './errors.ts';
import type { LedgerClient } from './ledger.ts';
import type { LogLine } from './log.ts';
import { buildModelCall, callModel, type Question } from './upstream.ts';

export interface Answer {
  /** What the model wrote, as JSON. NOT checked here. */
  json: unknown;
  model: string;
  usage: { input_tokens: number; output_tokens: number };
}

export interface AskContext {
  config: Config;
  ledger: Pick<LedgerClient, 'admit' | 'settle'>;
  fetcher: typeof fetch;
  /** The client's address as Cloudflare reports it. */
  address: string | null;
  /** Filled in along the way, for the log line. */
  facts: Partial<LogLine>;
}

const noBudget = (retryAfterS?: number) =>
  new ApiError('budget_exhausted', "Today's budget is used up.", retryAfterS === undefined ? {} : { retryAfterS });

export async function ask(job: JobName, question: Question, { config, ledger, fetcher, address, facts }: AskContext): Promise<Answer> {
  const { maxOutputTokens, timeoutMs, perHour, perDay } = config.jobs[job];
  const call = buildModelCall(question, maxOutputTokens, config);
  const worst = costOf(call.atMost, config);

  const admitted = await ledger
    .admit({ job, network: networkOf(address), perHour, perDay, worst, budget: config.budgetMicroUsd, clientBudget: config.clientBudgetMicroUsd })
    .catch(() => {
      // Without the ledger nobody knows what was spent, so nothing more is.
      facts.fault = 'ledger';
      throw noBudget();
    });
  if (!admitted.ok) {
    if (admitted.reason === 'budget_exhausted') throw noBudget(admitted.retryAfterS);
    if (admitted.reason === 'busy') throw new ApiError('upstream_failed', 'Many people are asking right now.', { status: 503, retryAfterS: admitted.retryAfterS });
    throw new ApiError('rate_limited', 'You have asked for this several times already.', { retryAfterS: admitted.retryAfterS, scope: admitted.scope });
  }

  const { answer, usage, status } = await callModel(call, timeoutMs, fetcher);
  facts.upstream_status = status;
  const cost = usage === 'unknown' ? worst : usage === 'nothing' ? 0 : costOf(usage, config);
  facts.cost_micro_usd = cost;
  // If this fails the worst case stays counted, which is safe, and the person still gets
  // the answer that was paid for.
  await ledger.settle(admitted.id, cost).catch(() => { facts.fault = 'settle'; });

  const tokens = typeof usage === 'string' ? { input_tokens: 0, output_tokens: 0 } : usage;
  Object.assign(facts, tokens);
  if (answer instanceof ApiError) throw answer;
  return { ...answer, usage: tokens };
}
