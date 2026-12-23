// How each job becomes a question to the model, and what is done with the answer. The prompts
// and schemas are the core's, passed on unchanged in meaning; the core tests them.
import type { NarrativeRequest, ReplyRequest } from './contract.ts';
import { buildNarratorPrompt, buildReadingPrompt, buildReplyPrompt, checkReading, narrativeJsonSchema, readingJsonSchema, replyJsonSchema } from './core.ts';
import { imageTokensAtMost } from './cost.ts';
import { ENDPOINTS, type JobName } from './endpoints.ts';
import { ApiError } from './errors.ts';
import type { CheckedImage } from './image.ts';
import type { LogLine } from './log.ts';
import type { Question } from './upstream.ts';

export interface Prepared {
  question: Question;
  /** For the log line. Numbers only. */
  sizes: Partial<LogLine>;
  /** Looks at the model's answer once it is paid for. Without it the answer goes to the device
   *  as it came, which is the rule: the device has what is needed to check it. */
  finish?: (json: unknown, facts: Partial<LogLine>) => unknown;
}

/** Checks a body and turns it into the question. Throws an ApiError when the body is refused,
 *  which is before the ledger or the model hear of it. */
export const PREPARE: Readonly<Record<JobName, (body: unknown) => Prepared>> = {
  narrative(body) {
    const request = ENDPOINTS.narrative.validate(body) as NarrativeRequest;
    const { system, user } = buildNarratorPrompt(request);
    return { question: { system, content: user, schema: narrativeJsonSchema }, sizes: { excerpts: request.excerpts.length } };
  },

  replies(body) {
    const { system, user } = buildReplyPrompt(ENDPOINTS.replies.validate(body) as ReplyRequest);
    return {
      question: { system, content: user, schema: replyJsonSchema },
      sizes: {},
      finish(json, facts) {
        const stop = (json as { stop?: unknown } | null)?.stop;
        if (typeof stop === 'string' && stop !== 'none') facts.stopped = true;
        return json;
      },
    };
  },

  screenshot(body) {
    const { type, data, bytes, width, height } = ENDPOINTS.screenshot.validate(body) as CheckedImage;
    const { system, user } = buildReadingPrompt();
    return {
      question: { system, content: user, image: { type, data, tokensAtMost: imageTokensAtMost(width, height) }, schema: readingJsonSchema },
      sizes: { image_bytes: bytes, image_pixels: width * height },
      // Unlike the other two, the device has nothing to compare a reading with, so what is not
      // a list of messages stops here. Whether it is right, the reader says.
      finish(json) {
        const { ok, reading } = checkReading(json);
        if (!ok) throw new ApiError('upstream_failed', 'The model sent something unreadable.');
        return reading;
      },
    };
  },
};
