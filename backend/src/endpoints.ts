// What the backend can be asked for: the address, the size limit, the check of the body and the
// name of the answer's field. Shared by the Worker and the dev server, so it loads no core.
import { LIMITS, validateRequest } from './validate.ts';

export const JOBS = ['narrative'] as const;
export type JobName = (typeof JOBS)[number];

export interface Endpoint {
  /** Always POST with a JSON body. */
  path: string;
  /** The field of the answer that holds what the model wrote. */
  key: string;
  bodyBytes: number;
  /** Returns the body unchanged, or throws an ApiError the client may read. */
  validate: (body: unknown) => unknown;
}

export const ENDPOINTS: Readonly<Record<JobName, Endpoint>> = {
  narrative: { path: '/v1/narrative', key: 'narrative', bodyBytes: LIMITS.bodyBytes, validate: validateRequest },
};

/** The job at this address, if there is one. Exact: no trailing slash, no other case. */
export const jobAt = (pathname: string): JobName | undefined => JOBS.find((job) => ENDPOINTS[job].path === pathname);
