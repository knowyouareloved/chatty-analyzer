import { describe, expect, it } from 'vitest';
import { render } from '../test/render';
import { Card } from './Card';

describe('Card', () => {
  it('renders a plain surface with its children', () => {
    const { container } = render(
      <Card>
        <p>Body</p>
      </Card>,
    );
    const card = container.firstElementChild!;
    expect(card.tagName).toBe('DIV');
    expect(card.className).toBe('card');
    expect(card.textContent).toBe('Body');
  });

  it('puts label, title, body and actions in that order', () => {
    const { container } = render(
      <Card label="On this device" icon="device" title="Nothing is uploaded" actions={<button>OK</button>}>
        <p>Body</p>
      </Card>,
    );
    const kids = Array.from(container.firstElementChild!.children).map((e) => e.className || e.tagName);
    expect(kids).toEqual(['card__label label', 'card__title', 'P', 'card__actions']);
    expect(container.querySelector('.card__label svg')).not.toBeNull();
  });

  it('uses the requested heading level', () => {
    const { container } = render(<Card title="T" level={3} />);
    expect(container.querySelector('h3.card__title')?.textContent).toBe('T');
  });

  it('marks the variants', () => {
    expect(render(<Card variant="sunk" />).container.firstElementChild!.className).toBe('card card--sunk');
    expect(render(<Card variant="warn" />).container.firstElementChild!.className).toBe('card card--warn');
  });

  it('becomes a region named by its title when asked', () => {
    const { container } = render(<Card region id="safety" title="Read this first" />);
    const section = container.querySelector('section')!;
    expect(section.getAttribute('aria-labelledby')).toBe('safety-title');
    expect(container.querySelector('#safety-title')?.textContent).toBe('Read this first');
  });
});
