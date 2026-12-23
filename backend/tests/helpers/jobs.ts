// One valid request for each route, and what a pretend model writes back. Tests that hold for
// every route run over these.
import { answer as replies, full as replyRequest } from '../../../core/tests/helpers/reply.ts';
import type { JobName } from '../../src/endpoints.ts';
import { ENDPOINTS, JOBS } from '../../src/endpoints.ts';
import { screenshotRequest } from './images.ts';
import { modelMessage } from './model.ts';
import { sampleRequest } from './request.ts';

const WRITTEN: Readonly<Record<JobName, () => unknown>> = {
  narrative: () => ({ v: 1, lang: 'en', headline: 'h', sections: [] }),
  replies,
  screenshot: () => ({ v: 1, messages: [{ sender: 'them', text: 'are you up' }, { sender: 'you', text: 'yes' }] }),
};
const BODY: Readonly<Record<JobName, () => object>> = { narrative: sampleRequest, replies: replyRequest, screenshot: () => screenshotRequest() };

export interface Sample {
  job: JobName;
  path: string;
  /** The field of the answer. */
  key: string;
  body: () => object;
  written: () => unknown;
  /** The provider's whole answer around it. */
  message: (change?: Record<string, unknown>) => Record<string, unknown>;
}
const sample = (job: JobName): Sample => {
  const { path, key } = ENDPOINTS[job];
  return { job, path, key, body: BODY[job], written: WRITTEN[job], message: (change) => modelMessage({ content: [{ type: 'text', text: JSON.stringify(WRITTEN[job]()) }], ...change }) };
};

export const SAMPLES = Object.fromEntries(JOBS.map((job) => [job, sample(job)])) as Record<JobName, Sample>;
/** For describe.each: the job's name first, so that a failure says which route. */
export const EVERY_JOB = JOBS.map((job): [JobName, Sample] => [job, SAMPLES[job]]);
