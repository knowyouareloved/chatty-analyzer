import type { CSSProperties } from 'react';
import { cx } from './cx';
import { Icon } from './Icon';

interface ProgressProps {
  /** 0 to 100, or undefined when the length is not known (a travelling stroke). */
  value?: number;
  /** Id of the element that names what is progressing. */
  labelledBy?: string;
  label?: string;
  /** What a screen reader says instead of a bare percentage ("Step 2 of 3: finding messages"). */
  valueText?: string;
}

export function Progress({ value, labelledBy, label, valueText }: ProgressProps) {
  const known = typeof value === 'number' && Number.isFinite(value);
  const v = known ? Math.round(Math.min(100, Math.max(0, value))) : undefined;
  return (
    <div
      className={cx('progress', !known && 'progress--busy')}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={v}
      aria-valuetext={valueText}
      aria-labelledby={labelledBy}
      aria-label={labelledBy ? undefined : label}
      style={known ? ({ '--value': v } as CSSProperties) : undefined}
    />
  );
}

export type StepState = 'done' | 'current' | 'waiting';

export interface Step {
  key: string;
  label: string;
  state: StepState;
  /** A short detail on the right, for example a count. */
  detail?: string;
}

/** The steps under the stroke while a chat is imported. */
export function Steps({ steps, label }: { steps: readonly Step[]; label?: string }) {
  return (
    <ol className="steps" aria-label={label}>
      {steps.map((s) => (
        <li key={s.key} data-state={s.state} aria-current={s.state === 'current' ? 'step' : undefined}>
          <Icon name={s.state === 'done' ? 'check' : 'dot'} />
          <span>{s.label}</span>
          {s.detail && <span className="small muted num">{s.detail}</span>}
        </li>
      ))}
    </ol>
  );
}
