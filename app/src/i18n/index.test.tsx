import { describe, expect, it } from 'vitest';
import { render } from '../test/render';
import { I18nProvider, useI18n } from './index';

function Sample() {
  const { t, f, lang } = useI18n();
  return (
    <p data-lang={lang}>
      {t('me.count', { n: f.int(11739) })} / {f.date('2025-01-10')}
    </p>
  );
}

describe('I18nProvider', () => {
  it('gives the tree words and number formats for the language', () => {
    const { container } = render(
      <I18nProvider lang="es">
        <Sample />
      </I18nProvider>,
    );
    expect(container.textContent).toBe('11.739 mensajes / 10 ene 2025');
  });

  it('sets <html lang> and follows a language switch', () => {
    const view = render(
      <I18nProvider lang="ja">
        <Sample />
      </I18nProvider>,
    );
    expect(document.documentElement.lang).toBe('ja');
    expect(view.container.textContent).toBe('11,739\u2060件 / 2025年1月10日');
    view.rerender(
      <I18nProvider lang="en">
        <Sample />
      </I18nProvider>,
    );
    expect(document.documentElement.lang).toBe('en');
    expect(view.container.textContent).toBe('11,739 messages / 10 Jan 2025');
  });

  it('fails loudly without a provider', () => {
    expect(() => render(<Sample />)).toThrow(/I18nProvider/);
  });
});
