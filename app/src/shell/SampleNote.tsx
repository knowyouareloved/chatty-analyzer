import { useI18n } from '../i18n';
import type { ChatRecord } from '../storage';
import { Icon } from '../ui/Icon';

/** On every screen about the sample chat: the people are made up, the counting is real. */
export function SampleNote({ chat }: { chat: ChatRecord }) {
  const { t } = useI18n();
  if (!chat.sample) return null;
  return (
    <p className="inline-note" data-sample>
      <Icon name="info" />
      <span>{t('sample.note')}</span>
    </p>
  );
}
