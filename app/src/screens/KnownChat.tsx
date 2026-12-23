import type { Known } from '../flows/bringIn';
import { useI18n } from '../i18n';
import { chatTitle, isolate } from '../overview/chatNames';
import { Page } from '../shell/Page';
import { Button } from '../ui/Button';

interface KnownChatProps {
  known: Known;
  busy: boolean;
  onUpdate: () => void;
  onKeep: () => void;
  onCancel: () => void;
}

/**
 * The file has the same two names as a stored chat (PRODUCT.md 10.3). The two are already put
 * together in memory, so the question says what an update would do, in numbers; nothing is
 * stored before the answer. With no message in both, the names may belong to two different
 * people: then keeping both comes first.
 */
export function KnownChat({ known, busy, onUpdate, onKeep, onCancel }: KnownChatProps) {
  const { t, f } = useI18n();
  const { added, already, changed, clockShift, datesTurned } = known.merged;
  const apart = already === 0;
  const title = t(apart ? 'merge.apart.title' : 'merge.title');
  const keep = (
    <Button variant={apart ? 'primary' : 'secondary'} block onClick={onKeep} disabled={busy} key="keep">
      {t('merge.keep')}
    </Button>
  );
  const update = (
    <Button variant={apart ? 'secondary' : 'primary'} block onClick={onUpdate} busy={busy} key="update">
      {t(apart ? 'merge.join' : 'merge.update')}
    </Button>
  );
  return (
    <Page title={title}>
      <div className="stack" style={{ '--gap': 'var(--space-5)' } as React.CSSProperties} data-known={apart ? 'apart' : 'same'}>
        <div className="page-head">
          <h1>{title}</h1>
          <p className="muted">{apart ? t('merge.apart.body') : t('merge.body', { name: isolate(chatTitle(known.stored)) })}</p>
        </div>
        {!apart && (
          <div className="stack stack--tight num">
            <p>{t('merge.count', { n: f.int(added), m: f.int(already) })}</p>
            {changed > 0 && <p>{t('merge.count.changed', { n: f.int(changed) })}</p>}
            {datesTurned && <p>{t('merge.dates')}</p>}
            {clockShift !== 0 && <p className="small muted">{t('merge.clock')}</p>}
          </div>
        )}
        <div className="stack stack--tight">{apart ? [keep, update] : [update, keep]}</div>
        <Button variant="quiet" block onClick={onCancel} disabled={busy}>
          {t('common.cancel')}
        </Button>
      </div>
    </Page>
  );
}
