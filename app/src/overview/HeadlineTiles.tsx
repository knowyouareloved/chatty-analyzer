import type { Stats } from '../core';
import { useI18n } from '../i18n';
import { fill } from '../i18n/translate';
import { isolate } from './chatNames';
import { Stats as StatGrid, StatTile } from '../ui/StatTile';
import { headline } from './headline';

/** "You 41% · Maya 59%" as its two halves, cut at the separator before the name. */
function halves(template: string): [string, string] {
  const at = template.indexOf('{name}');
  if (at < 0) return [template, ''];
  return [template.slice(0, at).replace(/[\s·・]+$/u, ''), template.slice(at)];
}

/**
 * The headline numbers (PRODUCT.md 6.5), each formatted for the language. "Typical" reply
 * time is the median; an average is never shown under that label.
 */
export function HeadlineTiles({ stats }: { stats: Stats }) {
  const { t, f } = useI18n();
  const h = headline(stats);
  const name = h.themName;
  const units = { min: t('unit.min') };
  const days = (n: number) => t(n === 1 ? 'unit.days.one' : 'unit.days');

  const [shareYou, shareThem] = halves(t('stat.share'));
  // `fill` puts values in as they are: String.replace would read "$&" in a name as a pattern.
  const share = { a: h.youShare, b: h.themShare, name: isolate(name) };
  const fillShare = (s: string) => fill(s, share);

  const reply = (minutes: number | null) =>
    minutes === null ? { value: '–', unit: undefined } : f.duration(minutes, units);
  const youReply = reply(h.youReplyMin);
  const themReply = reply(h.themReplyMin);

  return (
    <StatGrid label={t('nav.overview')}>
      <StatTile
        wide
        name="messages"
        raw={h.messages}
        value={f.int(h.messages)}
        label={t('stat.messages')}
        split={h.youShare}
        legend={{ you: fillShare(shareYou), them: fillShare(shareThem) }}
      />
      <StatTile name="days" raw={h.daysActive} value={f.int(h.daysActive)} label={t('stat.days')} />
      <StatTile name="streak" raw={h.longestStreakDays} value={f.int(h.longestStreakDays)} unit={days(h.longestStreakDays)} label={t('stat.streak')} />
      <StatTile name="reply-you" raw={h.youReplyMin} value={youReply.value} unit={youReply.unit} label={t('stat.reply.you')}>
        {h.youReplyMin === null ? t('stat.none') : undefined}
      </StatTile>
      <StatTile name="reply-them" raw={h.themReplyMin} value={themReply.value} unit={themReply.unit} label={t('stat.reply.them')}>
        {h.themReplyMin === null ? t('stat.none') : undefined}
      </StatTile>
      <StatTile
        name="starts"
        raw={`${h.youStarts}/${h.themStarts}`}
        value={f.int(h.youStarts)}
        unit={`/ ${f.int(h.themStarts)}`}
        label={t('stat.starts')}
        legend={{ you: t('common.you'), them: name }}
      />
      <StatTile name="silence" raw={h.longestSilenceDays} value={f.int(h.longestSilenceDays)} unit={days(h.longestSilenceDays)} label={t('stat.silence')} />
      <StatTile name="record" raw={`${h.recordDay}:${h.recordCount}`} value={f.int(h.recordCount)} label={t('stat.record', { date: f.date(h.recordDay) })} />
      <StatTile name="late" raw={h.lateNightShare} value={f.percent(h.lateNightShare)} label={t('stat.late')} />
    </StatGrid>
  );
}
