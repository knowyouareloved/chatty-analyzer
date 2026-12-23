import type { Progress as EngineProgress } from '../engine/client';
import { IMPORT_STAGES, type Stage } from '../engine/protocol';
import { useI18n, type Key } from '../i18n';
import { Page } from '../shell/Page';
import { InlineNote } from '../shell/Promise';
import { Button } from '../ui/Button';
import { Progress, Steps, type Step } from '../ui/Progress';

const STEP_LABEL: Record<Stage, Key> = {
  reading: 'progress.step.open',
  parsing: 'progress.step.read',
  counting: 'progress.step.count',
};

/** How far the stroke is drawn when each step begins. Steps are real; the percentages only
 *  place them along the line. */
const VALUE_AT: Record<Stage, number> = { reading: 8, parsing: 38, counting: 72 };

/** From this many messages on, the screen says that it can take a minute. */
const LONG_CHAT = 100_000;

interface ImportProgressProps {
  /** The file being read, shown so the user knows which one. */
  fileName: string;
  progress: EngineProgress | null;
  /** The file is so big that it takes a while; also said once so many messages were read. */
  long?: boolean;
  onCancel: () => void;
}

/** The progress view of an import (PRODUCT.md 6.3): one stroke, three steps, a message count. */
export function ImportProgress({ fileName, progress, long, onCancel }: ImportProgressProps) {
  const { t, f } = useI18n();
  const current = progress?.stage ?? 'reading';
  const index = IMPORT_STAGES.indexOf(current);
  const steps: Step[] = IMPORT_STAGES.map((stage, i) => ({
    key: stage,
    label: t(STEP_LABEL[stage]),
    state: i < index ? 'done' : i === index ? 'current' : 'waiting',
  }));
  return (
    <Page title={t('progress.title')}>
      <div className="stack" style={{ '--gap': 'var(--space-6)' } as React.CSSProperties}>
        <div className="page-head">
          <h1 id="progress-title">{t('progress.title')}</h1>
          <p className="mono muted progress-file">{fileName}</p>
        </div>
        <div className="stack stack--tight">
          <Progress
            value={VALUE_AT[current]}
            labelledBy="progress-title"
            valueText={`${index + 1} / ${IMPORT_STAGES.length}: ${t(STEP_LABEL[current])}`}
          />
          {/* The count changes fast; step changes are what gets announced, below. */}
          <p className="small muted num progress-count" aria-live="off">
            {progress?.messages !== undefined ? t('progress.count', { n: f.int(progress.messages) }) : '\u00a0'}
          </p>
        </div>
        <div className="stack" aria-live="polite">
          <Steps steps={steps} />
          {(long || (progress?.messages ?? 0) >= LONG_CHAT) && <p className="muted">{t('progress.long')}</p>}
        </div>
        <InlineNote>{t('progress.note')}</InlineNote>
      </div>
      <div className="page__footer">
        <Button variant="quiet" block onClick={onCancel}>
          {t('common.cancel')}
        </Button>
      </div>
    </Page>
  );
}
