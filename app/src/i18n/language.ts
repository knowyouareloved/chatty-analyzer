import type { Language } from '../storage/records';

export const LANGUAGES: readonly Language[] = ['en', 'es', 'ja'];

/** Language names are never translated: each is written in its own language. */
export const LANGUAGE_NAMES: Record<Language, string> = { en: 'English', es: 'Español', ja: '日本語' };

/**
 * The first of the browser's preferred languages that RUMU speaks, otherwise English.
 * 'es-MX' and 'ja-JP' match by their primary subtag.
 */
export function pickLanguage(preferred: readonly string[] | undefined): Language {
  for (const tag of preferred ?? []) {
    const primary = tag.toLowerCase().split('-')[0];
    const found = LANGUAGES.find((l) => l === primary);
    if (found) return found;
  }
  return 'en';
}

export function browserLanguages(): readonly string[] {
  const nav = globalThis.navigator;
  if (!nav) return [];
  if (nav.languages && nav.languages.length > 0) return nav.languages;
  return nav.language ? [nav.language] : [];
}
