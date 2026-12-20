import type { SafetyFlag } from '../core';
import { useI18n, type Key } from '../i18n';
import { Icon } from '../ui/Icon';

/** The words for each flag the core can raise (PRODUCT.md 6.5). */
const FLAG_LABEL: Record<string, Key> = {
  consent: 'safety.flag.consent',
  sexual_health: 'safety.flag.sexual_health',
  gambling_money: 'safety.flag.gambling_money',
  substances: 'safety.flag.substances',
  control: 'safety.flag.control',
  crisis: 'safety.flag.crisis',
};

/**
 * The safety-first card. Shown whenever the core found flagged moments, always before any
 * number, and it cannot be dismissed. One row per topic: what, how many messages, first and
 * last date. No excerpts, no jokes, no softening. The crisis line appears only with the
 * crisis flag; the emergency line always does.
 */
export function SafetyCard({ flags }: { flags: readonly SafetyFlag[] }) {
  const { t, f } = useI18n();
  const raised = flags.filter((flag) => flag.count > 0);
  if (raised.length === 0) return null;
  // The core's six flags all have words. Should a newer core raise one this app cannot name,
  // the card still appears (safety first) but no raw identifier is printed as if it were copy.
  const known = raised.filter((flag) => FLAG_LABEL[flag.flag]);
  const crisis = known.some((flag) => flag.flag === 'crisis');
  return (
    <section className="card card--warn" aria-labelledby="safety-title" id="safety">
      <p className="card__label label">
        <Icon name="notice" />
        {t('safety.label')}
      </p>
      <h2 className="card__title" id="safety-title">
        {t('safety.title')}
      </h2>
      <p>{t('safety.body')}</p>
      <ul className="facts facts--count" hidden={known.length === 0}>
        {known.map((flag) => {
          // One message has one date, not a range from a day to the same day.
          const [count, range] = splitCount(
            flag.count === 1
              ? t('safety.count.one', { from: f.date(flag.firstIso) })
              : t('safety.count', { n: f.int(flag.count), from: f.date(flag.firstIso), to: f.date(flag.lastIso) }),
          );
          return (
            <li key={flag.flag} data-flag={flag.flag}>
              <strong>{t(FLAG_LABEL[flag.flag]!)}</strong>
              <span className="small num">
                {count}
                <span className="nowrap">{range}</span>
              </span>
            </li>
          );
        })}
      </ul>
      {crisis && <p>{t('safety.crisis')}</p>}
      <p className="small">{t('safety.emergency')}</p>
    </section>
  );
}

/** "3 messages · 14 Jun 2025 – 2 Nov 2025": keep the date range on one line when it wraps. */
function splitCount(text: string): [string, string] {
  const at = Math.max(text.indexOf('· '), text.indexOf('・'));
  if (at < 0) return [text, ''];
  const cut = text[at] === '・' ? at + 1 : at + 2;
  return [text.slice(0, cut), text.slice(cut)];
}
