import { useState, type ReactNode } from 'react';
import { useI18n } from '../i18n';
import type { Formatters, Translate } from '../i18n';
import type { Point } from './series';

/** A chart's numbers as a table: one header cell per column, one labelled row per point. */
export interface DataTable {
  /** Heading of the first column (what a row is: a month, an hour, a phrase). */
  head: string;
  columns: readonly string[];
  rows: readonly { key: string; label: string; cells: readonly string[] }[];
}

/** The usual table of a you/them chart: You, the other person's name, Total. */
export function peopleTable(
  series: readonly Point[],
  head: string,
  rowLabel: (key: string) => string,
  themName: string,
  { t, f }: { t: Translate; f: Formatters },
): DataTable {
  return {
    head,
    columns: [t('common.you'), themName, t('chart.col.total')],
    rows: series.map((p) => ({ key: p.key, label: rowLabel(p.key), cells: [f.int(p.you), f.int(p.them), f.int(p.total)] })),
  };
}

interface ChartCardProps {
  id: string;
  title: string;
  /** The other person's name, exactly as exported. Without it the chart has no you/them
   *  legend (a chart of one series does not need one). */
  themName?: string;
  /** One plain sentence under the chart (the busiest month, the busiest hour). */
  caption?: string;
  /** The chart itself. */
  children: ReactNode;
  /** The same data as a table, for anyone who cannot or would rather not read the picture. */
  table: DataTable;
}

/**
 * A chart with everything that makes it readable without seeing it: a heading, a legend with
 * names, a one-sentence summary, and the full data as a table behind "Show as a table".
 */
export function ChartCard({ id, title, themName, caption, children, table }: ChartCardProps) {
  const { t } = useI18n();
  const titleId = `${id}-title`;
  const [open, setOpen] = useState(false);
  return (
    <section className="card" aria-labelledby={titleId}>
      <div className="stack stack--tight">
        <h2 className="card__title" id={titleId}>
          {title}
        </h2>
        {themName !== undefined && (
          <ul className="legend" aria-hidden="true">
            <li className="legend__item">
              <span className="legend__key" />
              {t('common.you')}
            </li>
            <li className="legend__item">
              <span className="legend__key legend__key--b" />
              <span className="legend__name">{themName}</span>
            </li>
          </ul>
        )}
      </div>
      {children}
      {caption && <p className="small muted">{caption}</p>}
      <details className="chart-table" onToggle={(event) => setOpen(event.currentTarget.open)}>
        <summary>{t(open ? 'chart.table.hide' : 'chart.table.show')}</summary>
        <div className="chart-table__scroll">
          <table>
            <caption className="visually-hidden">{title}</caption>
            <thead>
              <tr>
                <th scope="col">{table.head}</th>
                {table.columns.map((column, i) => (
                  <th scope="col" key={i}>
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row) => (
                <tr key={row.key}>
                  <th scope="row">{row.label}</th>
                  {row.cells.map((cell, i) => (
                    <td key={i}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
