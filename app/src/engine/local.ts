import type { LocalRunner } from './client';
import { handleRequest } from './pipeline';
import { realCore } from './real-core';

/** The same pipeline as the worker, run on the page. Loaded only if a worker cannot be used. */
export const runLocally: LocalRunner = (request, emit, pause) => handleRequest(realCore, request, emit, pause);
