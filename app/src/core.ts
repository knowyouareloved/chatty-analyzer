// The ONE place the app imports the core from.
import type * as Core from '@rumu/core';

export * from '@rumu/core';

/** The functions the app calls. The engine pipeline takes this as a parameter so tests can
 *  pass a stand-in and the real core is bound in exactly one place (engine/real-core.ts). */
export type CoreApi = Pick<
  typeof Core,
  | 'parseChat'
  | 'openExport'
  | 'mergeChats'
  | 'participants'
  | 'computeStats'
  | 'findSafetyFlags'
  | 'buildNarrativeRequest'
  | 'prepareReply'
  | 'checkReplies'
  | 'rankReplies'
>;
