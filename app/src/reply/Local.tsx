import type { PreparedReply } from '../core';
import { useI18n } from '../i18n';
import { EvidenceList, MomentView } from './Parts';

/** What the chat itself shows about a message like this (PRODUCT.md 9.8): earlier moments with
 *  what the reader answered then, and the counts. All of it worked out on this device. */
export function Local({ prepared, name }: { prepared: PreparedReply; name: string }) {
  const { t } = useI18n();
  const { moments, evidence } = prepared.local;
  return (
    <>
      <section className="card" aria-labelledby="local-moments" data-local="moments">
        <h2 className="card__title" id="local-moments">
          {t('reply.local.moments')}
        </h2>
        {moments.length === 0 ? <p className="muted">{t('reply.local.moments.none')}</p> : <div className="stack">{moments.map((m) => <MomentView key={m.id} moment={m} name={name} />)}</div>}
      </section>
      <section className="card" aria-labelledby="local-evidence" data-local="evidence">
        <h2 className="card__title" id="local-evidence">
          {t('reply.send.evidence')}
        </h2>
        {evidence.length === 0 ? <p className="muted">{t('reply.local.evidence.none')}</p> : <EvidenceList evidence={evidence} name={name} />}
      </section>
    </>
  );
}
