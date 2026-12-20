import type { Language } from '../storage/records';
import { en, es, ja, type CopyKey } from './copy.generated';
import { provisionalEn, provisionalEs, provisionalJa, type ProvisionalKey } from './provisional';

export type Key = CopyKey | ProvisionalKey;
export type Params = Record<string, string | number>;

const TABLES: Record<Language, Record<Key, string>> = {
  en: { ...provisionalEn, ...en },
  es: { ...provisionalEs, ...es },
  ja: { ...provisionalJa, ...ja },
};

/** Fill `{name}` holes. A hole with no value is left visible: a loud bug beats a silent blank. */
export function fill(template: string, params?: Params): string {
  if (!params) return template;
  return template.replace(/\{([a-z]+)\}/g, (hole, name: string) =>
    name in params ? String(params[name]) : hole,
  );
}

export type Translate = (key: Key, params?: Params) => string;

export function translator(lang: Language): Translate {
  const table = TABLES[lang];
  return (key, params) => fill(table[key], params);
}

export function tableFor(lang: Language): Readonly<Record<Key, string>> {
  return TABLES[lang];
}
