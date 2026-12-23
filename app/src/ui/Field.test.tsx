import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render } from '../test/render';
import { Field } from './Field';

/** Type into a React-controlled input the way a browser would. */
function type(el: HTMLInputElement | HTMLTextAreaElement, text: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')!.set!;
  act(() => {
    setter.call(el, text);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

describe('Field', () => {
  it('ties label, input and hint together', () => {
    const { container } = render(<Field label="Name" value="" onChange={() => undefined} hint="As exported" />);
    const input = container.querySelector('input.field__input')!;
    const label = container.querySelector('label')!;
    expect(label.getAttribute('for')).toBe(input.id);
    const hint = container.querySelector('.field__hint')!;
    expect(input.getAttribute('aria-describedby')).toBe(hint.id);
    expect(input.hasAttribute('aria-invalid')).toBe(false);
  });

  it.each([false, true])('asks the browser to remember nothing of it (multiline: %s)', (multiline) => {
    const { container } = render(<Field label="Note" value="" onChange={() => undefined} multiline={multiline} />);
    expect(container.querySelector('.field__input')!.getAttribute('autocomplete')).toBe('off');
    expect(container.querySelector('.field__input')!.getAttribute('spellcheck')).toBe('false');
  });

  it('reports what is typed', () => {
    const onChange = vi.fn();
    const { container } = render(<Field label="Name" value="" onChange={onChange} />);
    type(container.querySelector('input')!, 'Leo');
    expect(onChange).toHaveBeenCalledWith('Leo');
  });

  it('is a textarea without spell check when multiline (a pasted chat is not prose)', () => {
    const onChange = vi.fn();
    const { container } = render(<Field label="Chat" value="" onChange={onChange} multiline rows={8} />);
    const area = container.querySelector('textarea.field__input')!;
    expect(area.getAttribute('rows')).toBe('8');
    expect(area.getAttribute('spellcheck')).toBe('false');
    type(area as HTMLTextAreaElement, '[10/01/2025, 11:11:00] Maya: hi');
    expect(onChange).toHaveBeenCalledWith('[10/01/2025, 11:11:00] Maya: hi');
  });

  it('shows an error instead of the hint, marks the input invalid and announces it', () => {
    const { container } = render(
      <Field label="Chat" value="x" onChange={() => undefined} hint="Paste it here" error="That is not a chat export." />,
    );
    expect(container.querySelector('.field__hint')).toBeNull();
    const error = container.querySelector('.field__error')!;
    expect(error.getAttribute('role')).toBe('alert');
    const input = container.querySelector('input')!;
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe(error.id);
  });
});
