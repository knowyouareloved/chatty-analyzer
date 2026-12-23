import type { ReplyRequest } from '../core';
import { useI18n } from '../i18n';
import { Icon } from '../ui/Icon';
import { RawRequest, RequestParts } from './Parts';

/** What went, from the stored request itself: one line, and all of it behind "See exactly". */
export function Sent({ request, name }: { request: ReplyRequest; name: string }) {
  const { t, f } = useI18n();
  const n = request.moments?.length ?? 0;
  return (
    <details className="rests sent" data-sent-moments={n}>
      <summary>
        <span className="sent__what">{n === 0 ? t('reply.options.sent.none') : n === 1 ? t('reply.options.sent.one') : t('reply.options.sent', { n: f.int(n) })}</span> {t('reply.options.sent.see')}
        <Icon name="chevron" />
      </summary>
      <div className="stack">
        <RequestParts request={request} name={name} />
        <RawRequest request={request} />
      </div>
    </details>
  );
}

