// What the backend can be asked for: the address, the size limit, the check of the body and the
// name of the answer's field. Shared by the Worker and the dev server.
import { checkScreenshot, IMAGE_LIMITS } from './image.ts';
import { checkReplyRequest, LIMITS, validateRequest } from './validate.ts';

export const JOBS = ['narrative', 'replies', 'screenshot'] as const;
export type JobName = (typeof JOBS)[number];

export interface Endpoint {
  /** Always POST with a JSON body. */
  path: string;
  /** The field of the answer that holds what the model wrote. */
  key: string;
  bodyBytes: number;
  /** Returns the body, checked, or throws an ApiError the client may read. */
  validate: (body: unknown) => unknown;
}

export const ENDPOINTS: Readonly<Record<JobName, Endpoint>> = {
  narrative: { path: '/v1/narrative', key: 'narrative', bodyBytes: LIMITS.bodyBytes, validate: validateRequest },
  replies: { path: '/v1/replies', key: 'replies', bodyBytes: LIMITS.replyBytes, validate: checkReplyRequest },
  screenshot: { path: '/v1/read-screenshot', key: 'reading', bodyBytes: IMAGE_LIMITS.bodyBytes, validate: checkScreenshot },
};

/** The job at this address, if there is one. Exact: no trailing slash, no other case. */
export const jobAt = (pathname: string): JobName | undefined => JOBS.find((job) => ENDPOINTS[job].path === pathname);
