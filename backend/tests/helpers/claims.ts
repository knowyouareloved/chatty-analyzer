import { checkNarrative, type NarrativeRequest } from '@rumu/core';

/** What the core's checker refuses in a narrative, as "section[index] reason"; empty when it
 *  passes whole. Index -1 is a whole section, or the whole narrative. */
export const problems = (narrative: unknown, request: NarrativeRequest): string[] =>
  checkNarrative(narrative, request).rejected.map((r) => `${r.section}[${r.index}] ${r.reason}`);
