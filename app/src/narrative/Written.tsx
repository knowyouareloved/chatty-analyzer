import { useState } from 'react';
import { SECTION_IDS, type Claim, type Excerpt, type Paragraph, type RejectReason, type SectionId } from '../core';
import { useI18n, type Key } from '../i18n';
import type { NarrativeRecord } from '../storage';
import { Banner } from '../ui/Banner';
import { Icon } from '../ui/Icon';
import { Message } from './Message';
import { sourceName, sourceValue, type SourceWords } from './sources';

const SECTION_TITLE: Record<SectionId, Key> = {
  summary: 'narr.section.summary',
  balance: 'narr.section.balance',
  rhythm: 'narr.section.rhythm',
  warmth: 'narr.section.warmth',
  phrases: 'narr.section.phrases',
  'turning-points': 'narr.section.turning_points',
  safety: 'narr.section.safety',
  closing: 'narr.section.closing',
};

const REJECT: Record<RejectReason, Key> = {
  shape: 'narr.reject.shape',
  'no-claim': 'narr.reject.no_claim',
  'stat-missing': 'narr.reject.stat_missing',
  'stat-wrong': 'narr.reject.stat_wrong',
  'stat-wrong-person': 'narr.reject.stat_wrong_person',
  'quote-not-found': 'narr.reject.quote_not_found',
  'quote-wrong-speaker': 'narr.reject.quote_wrong_speaker',
  'unclaimed-number': 'narr.reject.unclaimed_number',
  forbidden: 'narr.reject.forbidden',
};

/** How often each reason occurred, in the order the reasons are listed in the product spec. */
export function reasonCounts(rejected: readonly { reason: RejectReason }[]): { reason: RejectReason; count: number }[] {
  return (Object.keys(REJECT) as RejectReason[])
    .map((reason) => ({ reason, count: rejected.filter((r) => r.reason === reason).length }))
    .filter((entry) => entry.count > 0);
}

/** How much was thrown away, and why: part of how far to trust the rest (PRODUCT.md 8.13). */
export function Withheld({ rejected }: { rejected: NarrativeRecord['rejected'] }) {
  const { t, f } = useI18n();
  if (rejected.length === 0) return null;
  return (
    <>
      <p data-withheld={rejected.length}>
        {rejected.length === 1 ? t('narr.withheld.one') : t('narr.withheld', { n: f.int(rejected.length) })}
      </p>
      <details className="rests">
        <summary>
          {t('narr.why')}
          <Icon name="chevron" />
        </summary>
        <ul className="stack stack--tight">
          {reasonCounts(rejected).map(({ reason, count }) => (
            <li key={reason} data-reason={reason}>
              {t(REJECT[reason])}: {f.int(count)}
            </li>
          ))}
        </ul>
      </details>
    </>
  );
}

/** What one paragraph rests on: each number with its plain name, each quote in its message. */
function Rests({ claims, excerpts, words }: { claims: readonly Claim[]; excerpts: readonly Excerpt[]; words: SourceWords }) {
  const { t, f } = words;
  const [open, setOpen] = useState(false);
  const stats = claims.filter((c): c is Extract<Claim, { kind: 'stat' }> => c.kind === 'stat');
  const quotes = claims.filter((c): c is Extract<Claim, { kind: 'quote' }> => c.kind === 'quote');
  return (
    <details className="rests" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        {t(open ? 'rests.hide' : 'rests.show')}
        <Icon name="chevron" />
      </summary>
      <div className="rests__body">
        {stats.length > 0 && <p className="label">{t('rests.stat')}</p>}
        {stats.map((claim, i) => (
          <p className="claim" key={`s${i}`} data-path={claim.path}>
            <span className="claim__name">{sourceName(claim.path, words)}</span>
            <span className="claim__value">{sourceValue(claim.path, claim.value, words)}</span>
          </p>
        ))}
        {quotes.length > 0 && <p className="label">{t('rests.quote')}</p>}
        {quotes.map((claim, i) => {
          const excerpt = excerpts.find((e) => e.id === claim.excerpt);
          // The checker only lets a quote through when its excerpt exists; this is a guard.
          // Who wrote it is read from the excerpt itself (what was sent), not from the claim.
          if (!excerpt) return null;
          return <Message key={`q${i}`} sender={excerpt.sender} themName={words.them} when={f.date(excerpt.iso)} text={excerpt.text} quote={claim.text} />;
        })}
      </div>
    </details>
  );
}

function Para({ paragraph, excerpts, words, lang }: { paragraph: Paragraph; excerpts: readonly Excerpt[]; words: SourceWords; lang: string }) {
  return (
    <div className="para">
      {/* The model's words, in the language it wrote them in; the frame around is RUMU's. */}
      <p lang={lang}>{paragraph.text}</p>
      {paragraph.claims.length === 0 ? (
        <p className="small muted">{words.t('rests.closing')}</p>
      ) : (
        <Rests claims={paragraph.claims} excerpts={excerpts} words={words} />
      )}
    </div>
  );
}

/**
 * The written report as stored: only what passed the check. The headline and paragraphs are
 * the model's; everything around them is RUMU's and says so. Safety, when present, is first.
 */
export function Written({ record, themName }: { record: NarrativeRecord; themName: string }) {
  const { t, f } = useI18n();
  const words: SourceWords = { t, f, you: t('common.you'), them: themName };
  const { narrative, request } = record;
  const sections = SECTION_IDS.flatMap((id) => narrative.sections.filter((s) => s.id === id && s.paragraphs.length > 0));
  return (
    <>
      <Banner>
        <div className="stack stack--tight">
          <p>{t('narr.done')}</p>
          <Withheld rejected={record.rejected} />
        </div>
      </Banner>
      <div className="prose">
        {sections.map((section, at) => (
          <section className="prose__section" key={`${section.id}-${at}`} aria-labelledby={`n-${section.id}-${at}`} data-section={section.id}>
            <h2 className="label" id={`n-${section.id}-${at}`}>
              {t(SECTION_TITLE[section.id])}
            </h2>
            {section.paragraphs.map((paragraph, i) => (
              <Para key={i} paragraph={paragraph} excerpts={request.excerpts} words={words} lang={narrative.lang} />
            ))}
          </section>
        ))}
      </div>
      <p className="small muted">{t('narr.limits')}</p>
    </>
  );
}
