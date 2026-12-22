// The ONE place the app imports the core from.
import type * as Core from '@rumu/core';

export * from '@rumu/core';

/** The functions the app calls. The engine pipeline takes this as a parameter so tests can
 *  pass a stand-in and the real core is bound in exactly one place (engine/real-core.ts). */
export type CoreApi = Pick<
  typeof Core,
  'parseChat' | 'readExport' | 'participants' | 'computeStats' | 'findSafetyFlags' | 'buildNarrativeRequest'
>;

// Until CORE's checker is in this branch (see core-stand-in.ts). A local name wins over the
// star export above, so removing this line is the whole switch.
export { checkNarrative } from './core-stand-in';
