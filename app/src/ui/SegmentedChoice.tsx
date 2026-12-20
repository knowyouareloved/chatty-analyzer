import { useId } from 'react';

export interface SegOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedChoiceProps<T extends string> {
  /** Names the group for screen readers; hidden visually unless `showLegend`. */
  legend: string;
  options: readonly SegOption<T>[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
}

/** Two to four short options, one always selected. Native radios, so arrow keys just work. */
export function SegmentedChoice<T extends string>({ legend, options, value, onChange, disabled }: SegmentedChoiceProps<T>) {
  const name = useId();
  return (
    <fieldset className="seg" disabled={disabled}>
      <legend className="visually-hidden">{legend}</legend>
      {options.map((o) => (
        <label className="seg__option" key={o.value}>
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={o.value === value}
            onChange={() => onChange(o.value)}
          />
          <span>{o.label}</span>
        </label>
      ))}
    </fieldset>
  );
}
