// One narrative from start to finish: ask the ledger, call the model, settle the bill.
import { networkOf } from './client.ts';
import type { Config } from './config.ts';
import type { NarrativeRequest } from './contract.ts';
import { costOf, worstCost } from './cost.ts';
import { ApiError } from './errors.ts';
import type { LedgerClient } from './ledger.ts';
import type { LogLine } from './log.ts';
import { buildModelCall, callModel } from './upstream.ts';

export interface NarrativeAnswer {
  v: 1;
  /** What the model wrote, as JSON. NOT checked here: the device checks it before showing it. */
  narrative: unknown;
  model: string;
  usage: { input_tokens: number; output_tokens: number };
}

export interface NarrateContext {
  config: Config;
  ledger: Pick<LedgerClient, 'admit' | 'settle'>;
  fetcher: typeof fetch;
  /** The client's address as Cloudflare reports it. */
  address: string | null;
  /** Filled in along the way, for the log line. */
  facts: Partial<LogLine>;
}

const noBudget = (retryAfterS?: number) =>
  new ApiError('budget_exhausted', "Today's budget for narratives is used up.", retryAfterS === undefined ? {} : { retryAfterS });

export async function narrate(request: NarrativeRequest, { config, ledger, fetcher, address, facts }: NarrateContext): Promise<NarrativeAnswer> {
  const call = buildModelCall(request, config);
  const worst = worstCost(call, config);

  const admitted = await ledger
    .admit({ network: networkOf(address), perHour: config.perHour, perDay: config.perDay, worst, budget: config.budgetMicroUsd })
    .catch(() => {
      // Without the ledger nobody knows what was spent, so nothing more is.
      facts.fault = 'ledger';
      throw noBudget();
    });
  if (!admitted.ok) {
    if (admitted.reason === 'budget_exhausted') throw noBudget(admitted.retryAfterS);
    throw new ApiError('rate_limited', 'You have asked for several narratives already.', { retryAfterS: admitted.retryAfterS });
  }

  const { answer, usage, status } = await callModel(call, config.timeoutMs, fetcher);
  facts.upstream_status = status;
  const cost = usage === 'unknown' ? worst : usage === 'nothing' ? 0 : costOf(usage, config);
  facts.cost_micro_usd = cost;
  // If this fails the worst case stays counted, which is safe, and the person still gets
  // the narrative that was paid for.
  await ledger.settle(admitted.id, cost).catch(() => { facts.fault = 'settle'; });

  const tokens = typeof usage === 'string' ? { input_tokens: 0, output_tokens: 0 } : usage;
  Object.assign(facts, tokens);
  if (answer instanceof ApiError) throw answer;
  return { v: 1, narrative: answer.narrative, model: answer.model, usage: tokens };
}
