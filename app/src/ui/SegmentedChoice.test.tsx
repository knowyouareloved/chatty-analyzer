import { describe, expect, it, vi } from 'vitest';
import { click, render } from '../test/render';
import { SegmentedChoice } from './SegmentedChoice';

const options = [
  { value: 'en', label: 'English' },
  { value: 'es', label: 'Español' },
  { value: 'ja', label: '日本語' },
] as const;

describe('SegmentedChoice', () => {
  it('is a named group of native radios sharing one name', () => {
    const { container } = render(
      <SegmentedChoice legend="Language" options={options} value="es" onChange={() => undefined} />,
    );
    expect(container.querySelector('fieldset.seg legend')?.textContent).toBe('Language');
    const radios = Array.from(container.querySelectorAll<HTMLInputElement>('input[type="radio"]'));
    expect(radios).toHaveLength(3);
    expect(new Set(radios.map((r) => r.name)).size).toBe(1);
    expect(radios.map((r) => r.checked)).toEqual([false, true, false]);
  });

  it('reports the picked value', () => {
    const onChange = vi.fn();
    const { container } = render(
      <SegmentedChoice legend="Language" options={options} value="en" onChange={onChange} />,
    );
    click(container.querySelector('input[value="ja"]'));
    expect(onChange).toHaveBeenCalledWith('ja');
  });

  it('gives two groups on one page different names', () => {
    const { container } = render(
      <>
        <SegmentedChoice legend="A" options={options} value="en" onChange={() => undefined} />
        <SegmentedChoice legend="B" options={options} value="en" onChange={() => undefined} />
      </>,
    );
    const names = new Set(Array.from(container.querySelectorAll<HTMLInputElement>('input')).map((r) => r.name));
    expect(names.size).toBe(2);
  });

  it('can be named by a visible heading and mark each label\'s own language', () => {
    const { container } = render(
      <SegmentedChoice
        labelledBy="lang-heading"
        options={[
          { value: 'en', label: 'English', lang: 'en' },
          { value: 'ja', label: '日本語', lang: 'ja' },
        ]}
        value="en"
        onChange={() => undefined}
      />,
    );
    expect(container.querySelector('fieldset')!.getAttribute('aria-labelledby')).toBe('lang-heading');
    expect(container.querySelector('legend')).toBeNull();
    expect(container.querySelectorAll('span[lang]')[1]!.getAttribute('lang')).toBe('ja');
  });

  it('can be disabled as a whole', () => {
    const { container } = render(
      <SegmentedChoice legend="Language" options={options} value="en" onChange={() => undefined} disabled />,
    );
    expect(container.querySelector('fieldset')!.disabled).toBe(true);
  });
});
