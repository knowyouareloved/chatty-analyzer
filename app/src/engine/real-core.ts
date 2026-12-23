import {
  buildNarrativeRequest,
  checkReplies,
  computeStats,
  findSafetyFlags,
  mergeChats,
  openExport,
  parseChat,
  participants,
  prepareReply,
  rankReplies,
  type CoreApi,
} from '../core';

/** The real core, bound once. The worker and the in-process fallback both use this. */
export const realCore: CoreApi = {
  parseChat,
  openExport,
  mergeChats,
  participants,
  computeStats,
  findSafetyFlags,
  buildNarrativeRequest,
  prepareReply,
  checkReplies,
  rankReplies,
};
