// The ONE place the app imports the core from.
import type * as Core from '@rumu/core';
import type { buildNarrativeRequest } from './core-stand-in';

export * from '@rumu/core';

/** The functions the app calls. The engine pipeline takes this as a parameter so tests can
 *  pass a stand-in and the real core is bound in exactly one place (engine/real-core.ts). */
export type CoreApi = Pick<
  typeof Core,
  'parseChat' | 'readExport' | 'participants' | 'computeStats' | 'findSafetyFlags'
> & { buildNarrativeRequest: typeof buildNarrativeRequest };

// Until CORE's section-2 branch is in this one (see core-stand-in.ts). Local names win over
// the star export above, so removing these lines is the whole switch.
export { buildNarrativeRequest, checkNarrative, maskPrivate, MASK_EMAIL, MASK_LINK, MASK_PHONE, SECTION_IDS } from './core-stand-in';
export type {
  CheckResult,
  Claim,
  Excerpt,
  ExcerptWhy,
  Narrative,
  NarrativeLang,
  NarrativeRequest,
  Paragraph,
  RejectReason,
  Rejection,
  Section,
  SectionId,
  SentStats,
} from './core-stand-in';
