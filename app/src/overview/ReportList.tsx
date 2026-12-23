import { useEffect, useState } from 'react';
import { useI18n, type Key } from '../i18n';
import { PART_TITLE } from '../report/ReportPage';
import { REPORT_PARTS, routeHref, type ReportPart } from '../router';
import { useServices } from '../services';
import { Icon } from '../ui/Icon';

const PART_META: Record<ReportPart, Key> = {
  balance: 'report.balance.meta',
  rhythm: 'report.rhythm.meta',
  warmth: 'report.warmth.meta',
  words: 'report.words.meta',
};

/**
 * Where the overview leads on (PRODUCT.md 8.1): the four screens of the full report in one
 * list under "counted on this device", and the written report in a list of its own, so that
 * sentence never seems to cover text an AI wrote.
 */
export function ReportList({ chatId }: { chatId: string }) {
  const { t, f } = useI18n();
  const { storage } = useServices();
  // When a written report exists, its row says when it was made instead of pitching it.
  const [madeAt, setMadeAt] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    storage
      .getNarrative(chatId)
      .then((record) => {
        if (alive) setMadeAt(record ? record.createdAt : null);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [storage, chatId]);

  return (
    <section className="stack" aria-labelledby="report-list-title">
      <div className="stack stack--tight">
        <h2 className="card__title" id="report-list-title">
          {t('report.title')}
        </h2>
        <p className="small muted">{t('report.lead')}</p>
      </div>
      <ul className="list">
        {REPORT_PARTS.map((part) => (
          <li key={part}>
            <a className="row" href={routeHref({ name: 'report', chatId, part })} data-part={part}>
              <span className="row__body">
                <span className="row__title row__title--wrap">{t(PART_TITLE[part])}</span>
                <span className="row__meta">{t(PART_META[part])}</span>
              </span>
              <span className="row__trail">
                <Icon name="chevron" />
              </span>
            </a>
          </li>
        ))}
      </ul>
      <ul className="list">
        <li>
          <a className="row" href={routeHref({ name: 'narrative', chatId })} data-part="narrative">
            <span className="row__lead" aria-hidden="true">
              <Icon name="send" />
            </span>
            <span className="row__body">
              <span className="row__title row__title--wrap">{t('narr.title')}</span>
              <span className="row__meta">
                {madeAt === null ? t('narr.pitch') : t('narr.made', { date: f.date(new Date(madeAt).toISOString()) })}
              </span>
            </span>
            <span className="row__trail">
              <Icon name="chevron" />
            </span>
          </a>
        </li>
      </ul>
    </section>
  );
}

/** The way into the reply helper, with this chat chosen (PRODUCT.md 9.1). */
export function ReplyEntry({ chatId }: { chatId: string }) {
  const { t } = useI18n();
  return (
    <ul className="list">
      <li>
        <a className="row" href={routeHref({ name: 'reply-from', chatId })} data-part="reply">
          <span className="row__lead" aria-hidden="true">
            <Icon name="reply" />
          </span>
          <span className="row__body">
            <span className="row__title row__title--wrap">{t('reply.entry')}</span>
            <span className="row__meta">{t('reply.entry.meta')}</span>
          </span>
          <span className="row__trail">
            <Icon name="chevron" />
          </span>
        </a>
      </li>
    </ul>
  );
}
