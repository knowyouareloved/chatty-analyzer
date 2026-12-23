import type { LocalRunner } from './client';
import { handleRequest, type Keeper } from './pipeline';
import { realCore } from './real-core';

const keeper: Keeper = {};

/** The same pipeline as the worker, run on the page. Loaded only if a worker cannot be used. */
export const runLocally: LocalRunner = (request, emit, pause) => handleRequest(realCore, request, emit, pause, keeper);
