import { useId } from 'react';

export interface SegOption<T extends string> {
  value: T;
  label: string;
  /** The language the label is written in, when it differs from the page (language names). */
  lang?: string;
}

interface SegmentedChoiceProps<T extends string> {
  /** Names the group for screen readers (visually hidden). */
  legend?: string;
  /** Or: the id of a visible heading that names the group. */
  labelledBy?: string;
  options: readonly SegOption<T>[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
}

/** Two to four short options, one always selected. Native radios, so arrow keys just work. */
export function SegmentedChoice<T extends string>({ legend, labelledBy, options, value, onChange, disabled }: SegmentedChoiceProps<T>) {
  const name = useId();
  return (
    <fieldset className="seg" disabled={disabled} aria-labelledby={labelledBy}>
      {legend && <legend className="visually-hidden">{legend}</legend>}
      {options.map((o) => (
        <label className="seg__option" key={o.value}>
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={o.value === value}
            onChange={() => onChange(o.value)}
          />
          <span lang={o.lang}>{o.label}</span>
        </label>
      ))}
    </fieldset>
  );
}
