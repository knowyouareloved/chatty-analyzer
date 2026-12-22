import type { Language } from '../storage/records';
import { en, es, ja, type CopyKey } from './copy.generated';

export type Key = CopyKey;
export type Params = Record<string, string | number>;

const TABLES: Record<Language, Record<Key, string>> = { en, es, ja };

/** Fill `{name}` holes. A hole with no value is left visible: a loud bug beats a silent blank. */
export function fill(template: string, params?: Params): string {
  if (!params) return template;
  return template.replace(/\{([a-z]+)\}/g, (hole, name: string) =>
    name in params ? String(params[name]) : hole,
  );
}

/** Two or more sentences as one paragraph: a space between them, except in Japanese, where
 *  the full-width full stop already carries the gap. */
export function sentences(lang: Language, ...parts: string[]): string {
  return parts.join(lang === 'ja' ? '' : ' ');
}

export type Translate = (key: Key, params?: Params) => string;

export function translator(lang: Language): Translate {
  const table = TABLES[lang];
  return (key, params) => fill(table[key], params);
}

export function tableFor(lang: Language): Readonly<Record<Key, string>> {
  return TABLES[lang];
}
