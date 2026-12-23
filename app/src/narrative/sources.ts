import type { Formatters, Key, Translate } from '../i18n';
import { phraseKey } from '../report/Warmth';

// Plain names for what a paragraph rests on (PRODUCT.md 8.14). A stat claim carries a dot
// path into the stats that were sent ("totals.text.A") and a value; this turns the path into
// words and the value into the same form the report screens use. In a path, A is the other
// person and B is you, as in Stats.

export interface SourceWords {
  t: Translate;
  f: Formatters;
  /** How the two people are named on this device: "You" and the other person's real name. */
  you: string;
  them: string;
}

const FLAG: Record<string, Key> = {
  consent: 'safety.flag.consent',
  sexual_health: 'safety.flag.sexual_health',
  gambling_money: 'safety.flag.gambling_money',
  substances: 'safety.flag.substances',
  control: 'safety.flag.control',
  crisis: 'safety.flag.crisis',
};

const MONTHLY: Record<string, Key> = {
  count: 'src.month.text',
  init: 'src.month.starts',
  avg_len: 'src.month.length',
  affection: 'src.month.warmth',
  sorry: 'src.month.sorry',
};

const isMonth = (s: string | undefined): s is string => /^\d{4}-\d{2}$/.test(s ?? '');

/** The plain name of the number a path points at. Anything unknown is "a number from this chat". */
export function sourceName(path: string, { t, f, you, them }: SourceWords): string {
  const p = path.split('.');
  const who = (part: string | undefined) => (part === 'A' ? them : part === 'B' ? you : undefined);
  const withWho = (key: Key, part: string | undefined, more: Record<string, string> = {}) => {
    const name = who(part);
    return name === undefined ? undefined : t(key, { ...more, who: name });
  };
  const other = t('src.other');

  switch (p[0]) {
    case 'totals':
      switch (p[1]) {
        case 'messages':
          return t('src.messages');
        case 'text':
          return withWho('src.text', p[2]) ?? other;
        case 'initiations':
          return withWho('src.starts', p[2]) ?? other;
        case 'days_active':
          return t('src.days');
        case 'record_day':
          return t('src.record');
        case 'longest_silence_days':
        case 'longest_silence':
          return t('src.silence');
        case 'longest_streak_days':
          return t('src.streak');
        case 'late_night_share':
          return t('src.late');
        default:
          return other;
      }
    case 'monthly': {
      const key = MONTHLY[p[2] ?? ''];
      return (key && isMonth(p[1]) && withWho(key, p[3], { month: f.month(p[1]) })) || other;
    }
    case 'ja':
      if (p[1] === 'monthly') {
        const key = p[3] === 'affection' ? MONTHLY.affection : p[3] === 'sorry' ? MONTHLY.sorry : undefined;
        return (key && isMonth(p[2]) && withWho(key, p[4], { month: f.month(p[2]) })) || other;
      }
      if (p[1] === 'lexicon' && p.length === 4) return withWho('src.phrase', p[3], { phrase: p[2]! }) ?? other;
      return other;
    case 'hours': {
      const hour = Number(p[2]);
      return (Number.isInteger(hour) && hour >= 0 && hour < 24 && withWho('src.hour', p[1], { hour: f.hour(hour) })) || other;
    }
    case 'reply_median_min':
      return withWho('src.reply', p[1]) ?? other;
    case 'range':
      return t('src.range');
    case 'lexicon': {
      if (p.length !== 3) return other;
      const key = phraseKey(p[1]!);
      return withWho('src.phrase', p[2], { phrase: key ? t(key) : p[1]! }) ?? other;
    }
    case 'top_emoji':
      return withWho('src.emoji', p[1]) ?? other;
    case 'call_minutes':
    case 'line_call_minutes':
      return withWho('src.calls', p[1]) ?? other;
    case 'both':
      return p[1] === 'text' ? t('src.both.text') : p[1] === 'initiations' ? t('src.both.starts') : other;
    case 'shares':
      return (p[1] === 'text' ? withWho('src.share.text', p[2]) : p[1] === 'initiations' ? withWho('src.share.starts', p[2]) : undefined) ?? other;
    case 'safety': {
      const topic = FLAG[p[1] ?? ''];
      return topic ? t('src.safety', { topic: t(topic) }) : other;
    }
    default:
      return other;
  }
}

const DAY = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2})?$/;

/** The value of a claim as the report screens would write it: grouped, with its unit. */
export function sourceValue(path: string, value: number | string, { t, f }: SourceWords): string {
  if (typeof value === 'string') return DAY.test(value) ? f.date(value) : value;
  const p = path.split('.');
  if (p[0] === 'shares' || path === 'totals.late_night_share') return f.percent(value);
  if (p[0] === 'reply_median_min') {
    const d = f.duration(value, { min: t('unit.min') });
    return f.amount(d.value, d.unit);
  }
  if (path === 'totals.longest_silence_days' || path === 'totals.longest_streak_days' || path === 'totals.days_active') {
    return f.amount(f.int(value), t(value === 1 ? 'unit.days.one' : 'unit.days'));
  }
  return Number.isInteger(value) ? f.int(value) : f.decimal(value);
}
