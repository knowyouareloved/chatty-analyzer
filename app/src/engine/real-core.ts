import { buildNarrativeRequest, computeStats, findSafetyFlags, parseChat, participants, prepareReply, readExport, type CoreApi } from '../core';

/** The real core, bound once. The worker and the in-process fallback both use this. */
export const realCore: CoreApi = { parseChat, readExport, participants, computeStats, findSafetyFlags, buildNarrativeRequest, prepareReply };
