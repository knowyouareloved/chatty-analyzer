import { useState } from 'react';
import { useI18n, type Key } from '../i18n';
import type { GuideApp } from '../router';
import { useServices } from '../services';
import { Page } from '../shell/Page';
import { InlineNote } from '../shell/Promise';
import { FilePicker } from '../ui/FilePicker';
import { SegmentedChoice } from '../ui/SegmentedChoice';
import { APP_NAMES, CHAT_FILES } from './exports';
import { useImporter } from './useImporter';

type Device = 'ios' | 'android';

/** The steps, per app and, where they differ, per phone (PRODUCT.md 10.2). */
const STEPS: Record<GuideApp, { trouble: Key; steps: readonly Key[] | Record<Device, readonly Key[]> }> = {
  whatsapp: {
    trouble: 'guide.whatsapp.trouble',
    steps: {
      ios: ['guide.whatsapp.ios.1', 'guide.whatsapp.ios.2', 'guide.whatsapp.ios.3', 'guide.whatsapp.ios.4'],
      android: ['guide.whatsapp.android.1', 'guide.whatsapp.android.2', 'guide.whatsapp.android.3', 'guide.whatsapp.android.4'],
    },
  },
  line: { trouble: 'guide.line.trouble', steps: ['guide.line.phone.1', 'guide.line.phone.2', 'guide.line.phone.3'] },
  telegram: {
    trouble: 'guide.telegram.trouble',
    steps: ['guide.telegram.computer.1', 'guide.telegram.computer.2', 'guide.telegram.computer.3', 'guide.telegram.computer.4'],
  },
  instagram: {
    trouble: 'guide.instagram.trouble',
    steps: ['guide.instagram.phone.1', 'guide.instagram.phone.2', 'guide.instagram.phone.3', 'guide.instagram.phone.4'],
  },
};

/** The phone in hand, from what the browser says; only a starting point, one press away from
 *  the other. A computer gets the iPhone's steps first: the export is made on a phone. */
export function likelyDevice(userAgent: string): Device {
  return /android/i.test(userAgent) ? 'android' : 'ios';
}

/** How to export a chat from one app, ending in the file picker itself. */
export function Guide({ app }: { app: GuideApp }) {
  const { t } = useI18n();
  const importer = useImporter();
  const { shell } = useServices();
  const [device, setDevice] = useState<Device>(() => likelyDevice(navigator.userAgent));
  if (importer.instead) return <>{importer.instead}</>;

  const { steps, trouble } = STEPS[app];
  const perDevice = !Array.isArray(steps);
  const keys = perDevice ? (steps as Record<Device, readonly Key[]>)[device] : (steps as readonly Key[]);
  const title = t('guide.title', { app: APP_NAMES[app] });
  return (
    <Page title={title} back={{ name: 'import' }}>
      <div className="stack" style={{ '--gap': 'var(--space-5)' } as React.CSSProperties} data-app={app}>
        <h1>{title}</h1>
        {perDevice && (
          <SegmentedChoice<Device>
            legend={t('guide.device')}
            options={[
              { value: 'ios', label: t('guide.ios') },
              { value: 'android', label: t('guide.android') },
            ]}
            value={device}
            onChange={setDevice}
          />
        )}
        <ol className="guide" role="list">
          {keys.map((key) => (
            <li key={key}>
              <span>{t(key)}</span>
            </li>
          ))}
        </ol>
        {shell.native && (app === 'whatsapp' || app === 'line') && <p>{t('guide.share')}</p>}
        <p className="small muted">{t('guide.moved')}</p>
        <section className="card card--sunk" aria-labelledby="trouble">
          <h2 className="card__title" id="trouble">
            {t('guide.trouble')}
          </h2>
          <p>{t(trouble)}</p>
        </section>
        <h2>{t('guide.then')}</h2>
        {importer.problem}
        <FilePicker title={t('import.pick')} meta={t('import.pick.meta')} drop={t('import.pick.drop')} accept={CHAT_FILES} onFile={(file) => void importer.file(file)} />
        <InlineNote>{t('import.private')}</InlineNote>
      </div>
    </Page>
  );
}
