// How each job becomes a question to the model. The prompts and schemas are the core's, passed
// on unchanged in meaning; the core tests them.
import type { NarrativeRequest } from './contract.ts';
import { buildNarratorPrompt, narrativeJsonSchema } from './core.ts';
import { ENDPOINTS, type JobName } from './endpoints.ts';
import type { LogLine } from './log.ts';
import type { Question } from './upstream.ts';

export interface Prepared {
  question: Question;
  /** Sizes for the log line. Numbers only. */
  facts: Partial<LogLine>;
}

/** Checks a body and turns it into the question. Throws an ApiError when the body is refused,
 *  which is before the ledger or the model hear of it. */
export const PREPARE: Readonly<Record<JobName, (body: unknown) => Prepared>> = {
  narrative(body) {
    const request = ENDPOINTS.narrative.validate(body) as NarrativeRequest;
    const { system, user } = buildNarratorPrompt(request);
    return { question: { system, content: user, schema: narrativeJsonSchema }, facts: { excerpts: request.excerpts.length } };
  },
};
