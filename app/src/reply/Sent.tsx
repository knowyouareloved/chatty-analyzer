import type { ReplyRequest } from '../core';
import { useI18n, type I18n } from '../i18n';
import { Icon } from '../ui/Icon';
import { RawRequest, RequestParts } from './Parts';

/** Everything that is in a request, named: "their message, 4 lines just before it, how you
 *  write". The same order as the parts, and nothing that is not in it. */
export function wentLine(request: ReplyRequest, { t, f }: I18n): string {
  const counted = (key: 'before' | 'moments', n: number) => (n === 1 ? t(`reply.went.${key}.one`) : t(`reply.went.${key}`, { n: f.int(n) }));
  const list = [
    t('reply.went.message'),
    request.care?.length ? t('reply.went.care') : '',
    request.note !== undefined ? t('reply.went.note') : '',
    request.before?.length ? counted('before', request.before.length) : '',
    request.moments?.length ? counted('moments', request.moments.length) : '',
    request.style ? t('reply.went.style') : '',
    request.them ? t('reply.went.them') : '',
    request.evidence?.length ? t('reply.went.evidence') : '',
    request.slang ? t('reply.went.slang') : '',
    request.avoid?.length ? t('reply.went.avoid') : '',
  ].filter(Boolean);
  return t('reply.went', { list: f.list(list) });
}

/** What went, from the stored request itself: one line, and all of it behind "See exactly". */
export function Sent({ request, name }: { request: ReplyRequest; name: string }) {
  const i18n = useI18n();
  const { t } = i18n;
  return (
    <details className="rests sent" data-sent-moments={request.moments?.length ?? 0}>
      <summary>
        <span className="sent__what">{wentLine(request, i18n)}</span> {t('reply.options.sent.see')}
        <Icon name="chevron" />
      </summary>
      <div className="stack">
        <RequestParts request={request} name={name} />
        <RawRequest request={request} />
      </div>
    </details>
  );
}

