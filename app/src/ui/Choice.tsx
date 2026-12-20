import { useId } from 'react';

export interface ChoiceOption {
  value: string;
  title: string;
  meta?: string;
}

interface ChoiceGroupProps {
  legend: string;
  /** Show the legend as visible text (it is always there for screen readers). */
  showLegend?: boolean;
  options: readonly ChoiceOption[];
  /** The chosen value, or null while nothing is chosen. */
  value: string | null;
  onChange: (value: string) => void;
}

/** Big radio rows where the whole row is the target ("which one is you"). */
export function ChoiceGroup({ legend, showLegend, options, value, onChange }: ChoiceGroupProps) {
  const name = useId();
  return (
    <fieldset className="stack stack--tight choices">
      <legend className={showLegend ? 'label choices__legend' : 'visually-hidden'}>{legend}</legend>
      {options.map((o) => (
        <label className="choice" key={o.value}>
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={o.value === value}
            onChange={() => onChange(o.value)}
          />
          <span className="choice__body">
            <span className="choice__title">{o.title}</span>
            {o.meta && <span className="choice__meta">{o.meta}</span>}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
