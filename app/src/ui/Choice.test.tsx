import { describe, expect, it, vi } from 'vitest';
import { click, render } from '../test/render';
import { Check, ChoiceGroup } from './Choice';

const people = [
  { value: 'Maya Ortiz', title: 'Maya Ortiz', meta: '6,890 messages' },
  { value: 'Leo Brandt', title: 'Leo Brandt', meta: '4,849 messages' },
];

describe('ChoiceGroup', () => {
  it('starts with nothing chosen when value is null', () => {
    const { container } = render(
      <ChoiceGroup legend="Which one is you?" options={people} value={null} onChange={() => undefined} />,
    );
    const radios = Array.from(container.querySelectorAll<HTMLInputElement>('input[type="radio"]'));
    expect(radios.map((r) => r.checked)).toEqual([false, false]);
    expect(container.querySelector('legend')?.className).toBe('visually-hidden');
  });

  it('shows title and meta and reports the choice', () => {
    const onChange = vi.fn();
    const { container } = render(
      <ChoiceGroup legend="Which one is you?" options={people} value={null} onChange={onChange} />,
    );
    expect(container.querySelectorAll('.choice__title')[1]!.textContent).toBe('Leo Brandt');
    expect(container.querySelectorAll('.choice__meta')[1]!.textContent).toBe('4,849 messages');
    click(container.querySelector('input[value="Leo Brandt"]'));
    expect(onChange).toHaveBeenCalledWith('Leo Brandt');
  });

  it('checks the chosen value', () => {
    const { container } = render(
      <ChoiceGroup legend="x" showLegend options={people} value="Maya Ortiz" onChange={() => undefined} />,
    );
    expect(container.querySelector<HTMLInputElement>('input[value="Maya Ortiz"]')!.checked).toBe(true);
    expect(container.querySelector('legend')?.className).toContain('label');
  });
});

describe('Check', () => {
  it('is a labelled native checkbox that reports its new state', () => {
    const onChange = vi.fn();
    const { container } = render(
      <Check checked={false} onChange={onChange} describedBy="why">
        I am 17 or older
      </Check>,
    );
    const input = container.querySelector<HTMLInputElement>('label.check input[type="checkbox"]')!;
    expect(input.checked).toBe(false);
    expect(input.getAttribute('aria-describedby')).toBe('why');
    expect(container.querySelector('label')!.textContent).toBe('I am 17 or older');
    click(input);
    expect(onChange).toHaveBeenCalledWith(true);
  });
});
