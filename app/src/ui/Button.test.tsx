import { describe, expect, it, vi } from 'vitest';
import { click, render } from '../test/render';
import { Button } from './Button';

describe('Button', () => {
  it('is a real button that does not submit forms by default', () => {
    const { container } = render(<Button>Continue</Button>);
    const b = container.querySelector('button')!;
    expect(b.type).toBe('button');
    expect(b.className).toBe('btn');
    expect(b.textContent).toBe('Continue');
  });

  it('maps variants and sizes to the design system classes', () => {
    const { container } = render(
      <Button variant="primary" block small>
        Go
      </Button>,
    );
    expect(container.querySelector('button')!.className).toBe('btn btn--primary btn--block btn--small');
    render(<Button variant="danger">Delete</Button>);
    expect(document.querySelector('.btn--danger')).not.toBeNull();
    render(<Button variant="quiet">Skip</Button>);
    expect(document.querySelector('.btn--quiet')).not.toBeNull();
  });

  it('calls onClick', () => {
    const onClick = vi.fn();
    const { container } = render(<Button onClick={onClick}>Go</Button>);
    click(container.querySelector('button'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('does not fire when disabled', () => {
    const onClick = vi.fn();
    const { container } = render(
      <Button onClick={onClick} disabled>
        Go
      </Button>,
    );
    click(container.querySelector('button'));
    expect(onClick).not.toHaveBeenCalled();
  });

  it('announces busy and ignores presses while busy', () => {
    const onClick = vi.fn();
    const { container } = render(
      <Button onClick={onClick} busy>
        Deleting
      </Button>,
    );
    const b = container.querySelector('button')!;
    expect(b.getAttribute('aria-busy')).toBe('true');
    click(b);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('renders a link when given href, so navigation stays navigable', () => {
    const { container } = render(
      <Button href="#/import" variant="primary">
        Add a chat
      </Button>,
    );
    const a = container.querySelector('a')!;
    expect(a.getAttribute('href')).toBe('#/import');
    expect(a.className).toBe('btn btn--primary');
    expect(container.querySelector('button')).toBeNull();
  });

  it('can point at the text that explains it', () => {
    const { container } = render(<Button describedBy="why">Continue</Button>);
    expect(container.querySelector('button')!.getAttribute('aria-describedby')).toBe('why');
  });
});
