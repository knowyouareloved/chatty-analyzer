import { useI18n } from '../i18n';

/** A section that has too little to draw keeps its title and says so; it is never missing. */
interface ThinProps {
  id: string;
  title: string;
  /** What can still be said in words, above the notice. */
  children?: React.ReactNode;
  /** Quiet lines that belong to the section with or without its chart. */
  after?: readonly string[];
}

export function Thin({ id, title, children, after }: ThinProps) {
  const { t } = useI18n();
  return (
    <section className="card" aria-labelledby={`${id}-title`} data-thin>
      <h2 className="card__title" id={`${id}-title`}>
        {title}
      </h2>
      {children}
      <p>
        <strong>{t('report.thin.title')}</strong>
      </p>
      <p className="small muted">{t('report.thin.body')}</p>
      {after?.map((note) => (
        <p className="small muted" key={note}>
          {note}
        </p>
      ))}
    </section>
  );
}
