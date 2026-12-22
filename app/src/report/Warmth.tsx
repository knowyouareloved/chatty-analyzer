import { useState, type CSSProperties } from 'react';
import { ChartCard, peopleTable } from '../charts/ChartCard';
import { Lines } from '../charts/Lines';
import { monthTicks, peak, THEM } from '../charts/series';
import { Thin } from '../charts/Thin';
import { tooFewMonths } from '../charts/thin';
import type { Stats } from '../core';
import { useI18n, type Key } from '../i18n';
import { isolate } from '../overview/chatNames';
import { affectionSeries, ledger, seriesTotals } from './warmth';

/**
 * Warmth over time (PRODUCT.md 8.6). It counts sentences, not feelings, and says which ones:
 * "warmth" is a bigger word than the thing being counted.
 */
export function WarmthSection({ stats }: { stats: Stats }) {
  const i18n = useI18n();
  const { t, f } = i18n;
  const name = stats.people[THEM];
  const series = affectionSeries(stats);
  const best = peak(series);
  if (!best) {
    return (
      <section className="card" aria-labelledby="chart-warmth-title">
        <h2 className="card__title" id="chart-warmth-title">
          {t('warmth.title')}
        </h2>
        <p>
          <strong>{t('warmth.none.title')}</strong>
        </p>
        <p className="small muted">{t('warmth.none.body')}</p>
        <p className="small muted">{t('warmth.counts')}</p>
      </section>
    );
  }
  const totals = seriesTotals(series);
  const whole = { a: f.int(totals.you), b: f.int(totals.them), name: isolate(name) };
  if (tooFewMonths(stats)) {
    // Two points are not a shape over time: the whole-chat count in words, and what counts.
    return (
      <Thin id="chart-warmth" title={t('warmth.title')} after={[t('warmth.counts'), t('warmth.note')]}>
        <p className="small muted">{t('warmth.explain')}</p>
        <p className="fact">{t('warmth.total', whole)}</p>
      </Thin>
    );
  }
  return (
    <ChartCard
      id="chart-warmth"
      title={t('warmth.title')}
      explain={t('warmth.explain')}
      fact={t('warmth.total', whole)}
      themName={name}
      lines
      caption={
        best.total === 1
          ? t('warmth.caption.one', { month: f.month(best.key) })
          : t('warmth.caption', { month: f.month(best.key), n: f.int(best.total) })
      }
      table={peopleTable(series, t('chart.col.month'), f.month, name, i18n)}
      after={[t('warmth.counts'), t('warmth.note')]}
    >
      <Lines
        id="chart-warmth"
        series={series}
        ticks={monthTicks(series)}
        tickLabel={f.monthShort}
        axisLabel={f.compact}
        alt={t('warmth.alt', {
          ...whole,
          from: f.month(series[0]!.key),
          to: f.month(series[series.length - 1]!.key),
          month: f.month(best.key),
          n: f.int(best.total),
        })}
      />
    </ChartCard>
  );
}

/** Plain names for the reference's lexicon labels (PRODUCT.md 8.7). */
const PHRASE: Record<string, Key> = {
  'baby / babe': 'phrase.baby',
  'mi amor / amor': 'phrase.amor',
  'guapa / guapo': 'phrase.guapa',
  'proud of you': 'phrase.proud',
  'miss you': 'phrase.miss',
  goodnight: 'phrase.goodnight',
  sorry: 'phrase.sorry',
  'not that deep': 'phrase.deep',
  'u hate me': 'phrase.hate',
  wya: 'phrase.wya',
  'are you mad': 'phrase.mad',
  bruh: 'phrase.bruh',
  'haha / lol': 'phrase.haha',
  jaja: 'phrase.jaja',
};

/** The copy key for a lexicon label, or undefined for one shown as it is (Japanese labels). */
export function phraseKey(label: string): Key | undefined {
  return Object.prototype.hasOwnProperty.call(PHRASE, label) ? PHRASE[label] : undefined;
}

/** Rows shown before "show all". */
export const LEDGER_FIRST = 8;

/** Who says what (PRODUCT.md 8.7): one row per phrase somebody used, most used first. */
export function LedgerSection({ stats }: { stats: Stats }) {
  const { t, f } = useI18n();
  const [all, setAll] = useState(false);
  const name = stats.people[THEM];
  const rows = ledger(stats);
  const max = rows.reduce((m, r) => Math.max(m, r.you, r.them), 0);
  const shown = all ? rows : rows.slice(0, LEDGER_FIRST);
  const label = (phrase: string) => {
    const key = phraseKey(phrase);
    return key ? t(key) : phrase;
  };
  const width = (n: number) => ({ '--v': ((n / max) * 100).toFixed(1) }) as CSSProperties;
  const top = rows[0];
  return (
    <section className="card" aria-labelledby="ledger-title" data-section="ledger">
      <h2 className="card__title" id="ledger-title">
        {t('ledger.title')}
      </h2>
      {!top ? (
        <p>{t('ledger.none')}</p>
      ) : (
        <>
          <p className="small muted">{t('ledger.explain')}</p>
          <ul className="legend" aria-hidden="true">
            <li className="legend__item">
              <span className="legend__key" />
              {t('common.you')}
            </li>
            <li className="legend__item">
              <span className="legend__key legend__key--b" />
              <span className="legend__name">{name}</span>
            </li>
          </ul>
          <ul
            className="ledger"
            aria-label={t('ledger.alt', { n: f.int(rows.length), phrase: label(top.phrase), a: f.int(top.you), b: f.int(top.them), name: isolate(name) })}
          >
            {shown.map((row) => (
              <li className="ledger__row" key={row.phrase} data-phrase={row.phrase} data-raw={`${row.you}/${row.them}`}>
                <span className="ledger__phrase" lang={phraseKey(row.phrase) ? undefined : 'ja'}>
                  {label(row.phrase)}
                  {row.them === 0 && <span className="ledger__only">{t('ledger.only.you')}</span>}
                  {row.you === 0 && <span className="ledger__only">{t('ledger.only.them', { name })}</span>}
                </span>
                <span className="ledger__counts">
                  <span className="you">
                    <span className="visually-hidden">{t('common.you')} </span>
                    {f.int(row.you)}
                  </span>
                  <span className="them">
                    <span className="visually-hidden">{name} </span>
                    {f.int(row.them)}
                  </span>
                </span>
                <span className="ledger__bars" aria-hidden="true">
                  {row.you > 0 && <span className="ledger__bar" style={width(row.you)} />}
                  {row.them > 0 && <span className="ledger__bar ledger__bar--b" style={width(row.them)} />}
                </span>
              </li>
            ))}
          </ul>
          {rows.length > LEDGER_FIRST && (
            <button className="btn btn--small" type="button" aria-expanded={all} onClick={() => setAll(!all)}>
              {all ? t('ledger.less') : t('ledger.more', { n: f.int(rows.length) })}
            </button>
          )}
        </>
      )}
    </section>
  );
}
