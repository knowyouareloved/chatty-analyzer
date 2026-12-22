import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import type { Language } from '../storage/records';
import { formatters, type Formatters } from './format';
import { sentences, translator, type Translate } from './translate';

export { LANGUAGE_NAMES, LANGUAGES, browserLanguages, pickLanguage } from './language';
export type { Formatters } from './format';
export type { Key, Params, Translate } from './translate';

export interface I18n {
  lang: Language;
  /** The exact words for a key, with `{holes}` filled. */
  t: Translate;
  /** Numbers and dates for the interface language. */
  f: Formatters;
  /** Sentences joined into one paragraph the way the language writes them. */
  join: (...parts: string[]) => string;
}

const Context = createContext<I18n | null>(null);

export function makeI18n(lang: Language): I18n {
  return { lang, t: translator(lang), f: formatters(lang), join: (...parts) => sentences(lang, ...parts) };
}

/**
 * Provides the interface language to the tree and keeps <html lang> in step with it, which
 * is what switches on the Japanese type rules in base.css and tells screen readers which
 * voice to use.
 */
export function I18nProvider({ lang, children }: { lang: Language; children: ReactNode }) {
  const value = useMemo(() => makeI18n(lang), [lang]);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useI18n(): I18n {
  const value = useContext(Context);
  if (!value) throw new Error('useI18n() needs an <I18nProvider> above it');
  return value;
}
