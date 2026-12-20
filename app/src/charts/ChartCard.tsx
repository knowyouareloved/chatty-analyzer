import { useState, type ReactNode } from 'react';
import { useI18n } from '../i18n';
import type { Point } from './series';

interface ChartCardProps {
  id: string;
  title: string;
  /** The other person's name, exactly as exported. */
  themName: string;
  /** One plain sentence under the chart (the busiest month, the busiest hour). */
  caption?: string;
  /** The chart itself. */
  children: ReactNode;
  /** The same data as a table, for anyone who cannot or would rather not read the picture. */
  table: { head: string; rows: readonly Point[]; rowLabel: (key: string) => string };
}

/**
 * A chart with everything that makes it readable without seeing it: a heading, a legend with
 * names, a one-sentence summary, and the full data as a table behind "Show as a table".
 */
export function ChartCard({ id, title, themName, caption, children, table }: ChartCardProps) {
  const { t, f } = useI18n();
  const titleId = `${id}-title`;
  const [open, setOpen] = useState(false);
  return (
    <section className="card" aria-labelledby={titleId}>
      <div className="stack stack--tight">
        <h2 className="card__title" id={titleId}>
          {title}
        </h2>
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
                <th scope="col">{t('common.you')}</th>
                <th scope="col">{themName}</th>
                <th scope="col">{t('chart.col.total')}</th>
              </tr>
            </thead>
            <tbody>
              {table.rows.map((p) => (
                <tr key={p.key}>
                  <th scope="row">{table.rowLabel(p.key)}</th>
                  <td>{f.int(p.you)}</td>
                  <td>{f.int(p.them)}</td>
                  <td>{f.int(p.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
