import { describe, expect, it, vi } from 'vitest';
import { click, render } from '../test/render';
import { List, ListRow } from './List';

describe('List and ListRow', () => {
  it('renders rows as list items inside a labelled list', () => {
    const { container } = render(
      <List label="Chats on this device">
        <ListRow title="Maya Ortiz" meta="11,739 messages" />
        <ListRow title="Sample" />
      </List>,
    );
    const ul = container.querySelector('ul.list')!;
    expect(ul.getAttribute('aria-label')).toBe('Chats on this device');
    expect(ul.querySelectorAll(':scope > li')).toHaveLength(2);
    expect(ul.querySelector('.row__title')?.textContent).toBe('Maya Ortiz');
    expect(ul.querySelector('.row__meta')?.textContent).toBe('11,739 messages');
  });

  it('is a link when given href', () => {
    const { container } = render(
      <List>
        <ListRow title="Maya" href="#/chat/1" current />
      </List>,
    );
    const a = container.querySelector('a.row')!;
    expect(a.getAttribute('href')).toBe('#/chat/1');
    expect(a.getAttribute('aria-current')).toBe('true');
  });

  it('is a button when given onClick', () => {
    const onClick = vi.fn();
    const { container } = render(
      <List>
        <ListRow title="Delete everything" danger onClick={onClick} />
      </List>,
    );
    const b = container.querySelector<HTMLButtonElement>('button.row')!;
    expect(b.className).toBe('row row--danger');
    expect(b.type).toBe('button');
    click(b);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('is plain content otherwise, with lead hidden from assistive tech and trail shown', () => {
    const { container } = render(
      <List>
        <ListRow title="Language" lead="L" trail={<span>English</span>} />
      </List>,
    );
    expect(container.querySelector('div.row')).not.toBeNull();
    expect(container.querySelector('.row__lead')?.getAttribute('aria-hidden')).toBe('true');
    expect(container.querySelector('.row__trail')?.textContent).toBe('English');
  });
});
