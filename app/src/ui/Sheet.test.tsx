import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { click, render } from '../test/render';
import { Sheet } from './Sheet';

describe('Sheet', () => {
  it('stays closed until opened, then opens as a modal named by its title', () => {
    const view = render(
      <Sheet open={false} onClose={() => undefined} title="Delete everything?">
        <p>This cannot be undone.</p>
      </Sheet>,
    );
    const dialog = view.container.querySelector('dialog')!;
    expect(dialog.open).toBe(false);
    view.rerender(
      <Sheet open onClose={() => undefined} title="Delete everything?">
        <p>This cannot be undone.</p>
      </Sheet>,
    );
    expect(dialog.open).toBe(true);
    const title = document.getElementById(dialog.getAttribute('aria-labelledby')!)!;
    expect(title.textContent).toBe('Delete everything?');
    const body = document.getElementById(dialog.getAttribute('aria-describedby')!)!;
    expect(body.textContent).toBe('This cannot be undone.');
  });

  it('closes the element when open turns false', () => {
    const view = render(<Sheet open onClose={() => undefined} title="T" />);
    const dialog = view.container.querySelector('dialog')!;
    expect(dialog.open).toBe(true);
    view.rerender(<Sheet open={false} onClose={() => undefined} title="T" />);
    expect(dialog.open).toBe(false);
  });

  it('uses the variant classes', () => {
    const { container } = render(<Sheet open onClose={() => undefined} title="T" variant="dialog" actions={<button>OK</button>} />);
    expect(container.querySelector('dialog')!.className).toBe('dialog');
    expect(container.querySelector('.dialog__title')).not.toBeNull();
    expect(container.querySelector('.dialog__actions button')).not.toBeNull();
  });

  it('asks to close on Esc instead of closing by itself', () => {
    const onClose = vi.fn();
    const { container } = render(<Sheet open onClose={onClose} title="T" />);
    const dialog = container.querySelector('dialog')!;
    const cancel = new Event('cancel', { cancelable: true });
    act(() => void dialog.dispatchEvent(cancel));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(cancel.defaultPrevented).toBe(true);
    expect(dialog.open).toBe(true);
  });

  it('asks to close on a backdrop click but not on a click inside', () => {
    const onClose = vi.fn();
    const { container } = render(
      <Sheet open onClose={onClose} title="T">
        <p>inside</p>
      </Sheet>,
    );
    click(container.querySelector('dialog p'));
    expect(onClose).not.toHaveBeenCalled();
    click(container.querySelector('dialog'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('cannot be dismissed while busy', () => {
    const onClose = vi.fn();
    const { container } = render(<Sheet open busy onClose={onClose} title="T" />);
    const dialog = container.querySelector('dialog')!;
    click(dialog);
    act(() => void dialog.dispatchEvent(new Event('cancel', { cancelable: true })));
    expect(onClose).not.toHaveBeenCalled();
  });
});
