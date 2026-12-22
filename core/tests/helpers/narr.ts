// A request from the sample chat and small builders for narratives, for the checker's tests.
import { buildNarrativeRequest, checkNarrative, type CheckResult, type Claim, type NarrativeRequest, type RejectReason, type SectionId } from '../../src/index';
import { sample } from './sample';

let cached: NarrativeRequest | undefined;
/** The sample chat as Leo ("you" = B) would send it, in English. */
export function sampleRequest(): NarrativeRequest {
  if (!cached) {
    const { messages, stats } = sample();
    cached = buildNarrativeRequest(messages, stats, { me: 'Leo Brandt', lang: 'en', sendNames: false });
  }
  return cached;
}
export const withLang = (lang: 'en' | 'es' | 'ja'): NarrativeRequest => ({ ...sampleRequest(), lang });

export const stat = (path: string, value: number | string): Claim => ({ kind: 'stat', path, value });
export const quote = (excerpt: string, text: string): Claim => ({ kind: 'quote', excerpt, text });

/** Excerpt ids of the sample request used in the tests. */
export const BET = 'm9424'; // you: "lost 400 on the match lol", 2025-11-22T14:31:24
export const RENT = 'm9425'; // them: "400?? leo thats rent money"
export const ASK = 'm9429'; // them: "can you send me the rent part before you bet anything else. im serious"

/** A narrative with one paragraph in one section. */
export const one = (text: string, claims: unknown, section: SectionId = 'summary', lang = 'en'): unknown => ({
  v: 1, lang, headline: 'A chat', sections: [{ id: section, paragraphs: [{ text, claims }] }],
});

/** Check one paragraph: undefined when it is accepted, otherwise why it was refused. */
export function verdict(text: string, claims: unknown, section: SectionId = 'summary', request: NarrativeRequest = sampleRequest()): RejectReason | undefined {
  const result = checkNarrative(one(text, claims, section, request.lang), request);
  const kept = result.narrative.sections.find((s) => s.id === section)?.paragraphs.length ?? 0;
  if (result.rejected.length === 0 && kept !== 1) throw new Error('neither accepted nor rejected');
  return result.rejected[0]?.reason;
}

export const check = (narrative: unknown, request: NarrativeRequest = sampleRequest()): CheckResult => checkNarrative(narrative, request);
