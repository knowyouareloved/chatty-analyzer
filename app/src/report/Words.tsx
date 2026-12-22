import { THEM } from '../charts/series';
import type { Stats } from '../core';
import { useI18n } from '../i18n';
import { cx } from '../ui/cx';
import { calls, longestMessages, topEmoji, topWords, type LongMessage, type Ranked } from './words';

/** How much of a long message is shown (PRODUCT.md 8.8). */
export const LONGEST_SHOWN = 280;

/** The first `limit` characters of a text, never cutting an emoji or an accent in half. */
export function firstCharacters(text: string, limit: number): { text: string; cut: boolean } {
  const points = Array.from(text);
  if (points.length <= limit) return { text, cut: false };
  return { text: `${points.slice(0, limit).join('')}…`, cut: true };
}

function Ranks({ items, emoji, none }: { items: readonly Ranked[]; emoji?: boolean; none: string }) {
  const { t, f } = useI18n();
  if (items.length === 0) return <p className="small muted">{none}</p>;
  return (
    <ol className={cx('ranks', emoji && 'ranks--emoji')}>
      {items.map((entry) => (
        <li className="rank" key={entry.item} data-raw={entry.count}>
          <span>{entry.item}</span>
          <span>
            {f.int(entry.count)}
            <span className="visually-hidden"> {t('chart.col.times')}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

/** Two ranked lists side by side: yours and theirs. Real lists, so they need no table. */
function Pair({ id, title, explain, you, them, name, emoji, none }: {
  id: string;
  title: string;
  explain: string;
  you: readonly Ranked[];
  them: readonly Ranked[];
  name: string;
  emoji?: boolean;
  none: string;
}) {
  const { t } = useI18n();
  return (
    <section className="card" aria-labelledby={`${id}-title`} data-section={id}>
      <h2 className="card__title" id={`${id}-title`}>
        {title}
      </h2>
      <p className="small muted">{explain}</p>
      <div className="pair">
        <div>
          <h3 className="label you">{t('common.you')}</h3>
          <Ranks items={you} emoji={emoji} none={none} />
        </div>
        <div>
          <h3 className="label them">{name}</h3>
          <Ranks items={them} emoji={emoji} none={none} />
        </div>
      </div>
    </section>
  );
}

export function WordsSection({ stats }: { stats: Stats }) {
  const { t } = useI18n();
  const words = topWords(stats);
  return (
    <Pair
      id="words"
      title={t('words.title')}
      explain={t(stats.ja ? 'words.explain.ja' : 'words.explain')}
      you={words.you}
      them={words.them}
      name={stats.people[THEM]}
      none={t('words.none')}
    />
  );
}

export function EmojiSection({ stats }: { stats: Stats }) {
  const { t } = useI18n();
  const emoji = topEmoji(stats);
  return (
    <Pair id="emoji" title={t('emoji.title')} explain={t('emoji.explain')} you={emoji.you} them={emoji.them} name={stats.people[THEM]} emoji none={t('emoji.none')} />
  );
}

/** The longest messages, exactly as written: a stroke in the writer's colour, never a bubble. */
export function LongestSection({ stats }: { stats: Stats }) {
  const { t, f } = useI18n();
  const name = stats.people[THEM];
  const longest = longestMessages(stats);
  const all: { who: 'you' | 'them'; message: LongMessage }[] = [
    ...longest.you.map((message) => ({ who: 'you' as const, message })),
    ...longest.them.map((message) => ({ who: 'them' as const, message })),
  ];
  let anyCut = false;
  const entries = all.map((entry) => {
    const shown = firstCharacters(entry.message.text, LONGEST_SHOWN);
    anyCut ||= shown.cut;
    return { ...entry, shown };
  });
  return (
    <section className="card" aria-labelledby="longest-title" data-section="longest">
      <h2 className="card__title" id="longest-title">
        {t('longest.title')}
      </h2>
      {entries.length === 0 ? (
        <p className="small muted">{t('words.none')}</p>
      ) : (
        <>
          <p className="small muted">{t('longest.explain')}</p>
          <div className="stack">
            {entries.map(({ who, message, shown }) => (
              <div className={cx('msg', who === 'them' && 'msg--them')} key={`${who}/${message.iso}/${message.length}`}>
                <p className="msg__meta">
                  <span className={cx('msg__who', who)}>{who === 'you' ? t('common.you') : name}</span>
                  <span>{t('longest.meta', { date: f.date(message.iso), n: f.int(message.length) })}</span>
                </p>
                <p className="msg__text">{shown.text}</p>
              </div>
            ))}
          </div>
          {anyCut && <p className="small muted">{t('longest.cut')}</p>}
        </>
      )}
    </section>
  );
}

/** Calls written down in the export: how many each placed and, when the file says, how long. */
export function CallsSection({ stats }: { stats: Stats }) {
  const { t, f } = useI18n();
  const name = stats.people[THEM];
  const found = calls(stats);
  if (!found) {
    return (
      <section className="card" aria-labelledby="calls-title" data-section="calls">
        <h2 className="card__title" id="calls-title">
          {t('calls.title')}
        </h2>
        <p>
          <strong>{t('calls.none.title')}</strong>
        </p>
        <p className="small muted">{t('calls.none.body')}</p>
      </section>
    );
  }
  const count = found.you + found.them;
  const minutes = Math.round(found.youMinutes + found.themMinutes);
  const split = (a: number, b: number) => t('stat.starts.split', { a: f.int(a), b: f.int(b), name });
  return (
    <section className="card" aria-labelledby="calls-title" data-section="calls">
      <h2 className="card__title" id="calls-title">
        {t('calls.title')}
      </h2>
      <p className="small muted">{t('calls.explain')}</p>
      <dl className="figures">
        <div data-figure="calls" data-raw={`${found.you}/${found.them}`}>
          <dt>{t(count === 1 ? 'calls.count.one' : 'calls.count')}</dt>
          <dd>{f.int(count)}</dd>
          <dd className="small muted">{split(found.you, found.them)}</dd>
        </div>
        {minutes > 0 ? (
          <div data-figure="call-minutes" data-raw={`${found.youMinutes}/${found.themMinutes}`}>
            <dt>{t(minutes === 1 ? 'calls.minutes.one' : 'calls.minutes')}</dt>
            <dd>{f.int(minutes)}</dd>
            <dd className="small muted">{split(Math.round(found.youMinutes), Math.round(found.themMinutes))}</dd>
          </div>
        ) : null}
      </dl>
      {minutes === 0 && <p className="small muted">{t('calls.nolength')}</p>}
    </section>
  );
}
