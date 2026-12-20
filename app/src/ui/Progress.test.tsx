import { describe, expect, it } from 'vitest';
import { render } from '../test/render';
import { Progress, Steps } from './Progress';

describe('Progress', () => {
  it('is a progressbar with its value and the --value the stroke is drawn from', () => {
    const { container } = render(<Progress value={62} label="Importing" />);
    const bar = container.querySelector<HTMLElement>('[role="progressbar"]')!;
    expect(bar.getAttribute('aria-valuenow')).toBe('62');
    expect(bar.getAttribute('aria-valuemin')).toBe('0');
    expect(bar.getAttribute('aria-valuemax')).toBe('100');
    expect(bar.getAttribute('aria-label')).toBe('Importing');
    expect(bar.style.getPropertyValue('--value')).toBe('62');
    expect(bar.className).toBe('progress');
  });

  it('clamps and rounds', () => {
    const over = render(<Progress value={140.4} />).container.querySelector('[role="progressbar"]')!;
    expect(over.getAttribute('aria-valuenow')).toBe('100');
    const under = render(<Progress value={-3} />).container.querySelector('[role="progressbar"]')!;
    expect(under.getAttribute('aria-valuenow')).toBe('0');
  });

  it('is indeterminate when the length is unknown: no value, travelling stroke', () => {
    const { container } = render(<Progress labelledBy="title" />);
    const bar = container.querySelector<HTMLElement>('[role="progressbar"]')!;
    expect(bar.className).toBe('progress progress--busy');
    expect(bar.hasAttribute('aria-valuenow')).toBe(false);
    expect(bar.getAttribute('aria-labelledby')).toBe('title');
    expect(bar.hasAttribute('aria-label')).toBe(false);
  });

  it('can say the step in words', () => {
    const { container } = render(<Progress value={66} valueText="Step 2 of 3: finding messages" />);
    expect(container.querySelector('[role="progressbar"]')!.getAttribute('aria-valuetext')).toBe(
      'Step 2 of 3: finding messages',
    );
  });
});

describe('Steps', () => {
  it('lists steps in order with their state and marks the current one', () => {
    const { container } = render(
      <Steps
        label="Import steps"
        steps={[
          { key: 'a', label: 'Reading the file', state: 'done', detail: '1.2 MB' },
          { key: 'b', label: 'Finding messages', state: 'current' },
          { key: 'c', label: 'Counting', state: 'waiting' },
        ]}
      />,
    );
    const items = Array.from(container.querySelectorAll('ol.steps > li'));
    expect(items.map((li) => li.getAttribute('data-state'))).toEqual(['done', 'current', 'waiting']);
    expect(items[1]!.getAttribute('aria-current')).toBe('step');
    expect(items[0]!.getAttribute('aria-current')).toBeNull();
    expect(items[0]!.querySelector('svg')!.getAttribute('data-icon')).toBe('check');
    expect(items[0]!.textContent).toContain('1.2 MB');
  });
});
