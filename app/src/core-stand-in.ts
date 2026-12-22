// STAND-IN, to be deleted: `checkNarrative` with the contract's signature and rules, used until
// CORE's checker is in this branch. Everything else that used to stand in here now comes
// from @rumu/core. When @rumu/core exports `checkNarrative`, delete this file, its test and
// its line in src/core.ts.

import { SECTION_IDS, type CheckResult, type Claim, type Narrative, type NarrativeRequest, type Paragraph, type RejectReason, type Rejection, type Section, type SectionId } from '@rumu/core';

function at(root: unknown, path: string): unknown {
  let node: unknown = root;
  for (const part of path.split('.')) {
    if (node === null || typeof node !== 'object' || !Object.prototype.hasOwnProperty.call(node, part)) return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return node;
}

const fold = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();
const numbersIn = (s: string) => (s.match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => Number(n.replace(/[.,](?=\d{3}\b)/g, '').replace(',', '.')));
const sameNumber = (a: number, b: number) => a === b || Math.round(a * 10) === Math.round(b * 10) || Math.round(a) === Math.round(b * 100);

function judge(p: unknown, section: SectionId, request: NarrativeRequest): RejectReason | null {
  const para = p as Partial<Paragraph> | null;
  if (!para || typeof para.text !== 'string' || !Array.isArray(para.claims)) return 'shape';
  if (section !== 'closing' && para.claims.length === 0) return 'no-claim';
  const covered: number[] = [];
  for (const claim of para.claims as Claim[]) {
    if (claim?.kind === 'stat') {
      const real = at(request.stats, String(claim.path));
      if (real === undefined || real === null || typeof real === 'object') return 'stat-missing';
      if (typeof real === 'number' ? typeof claim.value !== 'number' || !sameNumber(claim.value, real) : real !== claim.value) return 'stat-wrong';
      if (typeof real === 'number') covered.push(real);
    } else if (claim?.kind === 'quote') {
      const excerpt = request.excerpts.find((e) => e.id === claim.excerpt);
      if (!excerpt || typeof claim.text !== 'string' || fold(claim.text) === '' || !fold(excerpt.text).includes(fold(claim.text))) return 'quote-not-found';
    } else return 'shape';
  }
  let text = para.text;
  for (const claim of para.claims as Claim[]) if (claim.kind === 'quote') text = text.split(claim.text).join(' ');
  for (const n of numbersIn(text)) if (!covered.some((c) => sameNumber(n, c))) return 'unclaimed-number';
  if (section === 'safety' && /[!¡！]|\p{Extended_Pictographic}/u.test(para.text)) return 'forbidden';
  return null;
}

export function checkNarrative(narrative: unknown, request: NarrativeRequest): CheckResult {
  const empty: Narrative = { v: 1, lang: request.lang, headline: '', sections: [] };
  const n = narrative as Partial<Narrative> | null;
  if (!n || typeof n !== 'object' || n.v !== 1 || !Array.isArray(n.sections)) {
    return { ok: false, narrative: empty, rejected: [{ section: 'summary', index: -1, reason: 'shape' }], headlineDropped: true };
  }
  const rejected: Rejection[] = [];
  const sections: Section[] = [];
  const safetyAllowed = Object.keys((request.stats.safety as object | undefined) ?? {}).length > 0 || request.excerpts.some((e) => e.why === 'safety');
  for (const id of SECTION_IDS) {
    for (const section of n.sections.filter((s) => s?.id === id)) {
      if (!Array.isArray(section.paragraphs)) {
        rejected.push({ section: id, index: -1, reason: 'shape' });
        continue;
      }
      if (id === 'safety' && !safetyAllowed) {
        rejected.push({ section: id, index: -1, reason: 'forbidden' });
        continue;
      }
      const kept: Paragraph[] = [];
      section.paragraphs.forEach((p, index) => {
        const reason = judge(p, id, request);
        if (reason) rejected.push({ section: id, index, reason });
        else kept.push(p);
      });
      if (kept.length > 0) sections.push({ id, paragraphs: kept });
    }
  }
  const headlineOk = typeof n.headline === 'string' && n.headline.trim() !== '' && numbersIn(n.headline).length === 0;
  const ok = sections.some((s) => s.id !== 'closing');
  return {
    ok,
    narrative: { v: 1, lang: request.lang, headline: headlineOk ? n.headline!.trim() : '', sections: ok ? sections : [] },
    rejected,
    headlineDropped: !headlineOk,
  };
}
