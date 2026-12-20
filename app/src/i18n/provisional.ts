// Strings the app needs that docs/PRODUCT.md has no row for yet. They follow the document's
// tone rules (the same test checks them) but were written by stream APP, not DESIGN. When a
// key gets a row in PRODUCT.md, delete it here: the generated table then takes over, and the
// test below fails if a key exists in both places.

export const provisionalEn = {
  'stat.none': 'Not enough messages to say.',
  'loading': 'Loading',
} as const;

export type ProvisionalKey = keyof typeof provisionalEn;

export const provisionalEs: Record<ProvisionalKey, string> = {
  'stat.none': 'No hay mensajes suficientes para saberlo.',
  'loading': 'Cargando',
};

export const provisionalJa: Record<ProvisionalKey, string> = {
  'stat.none': 'メッセージが少ないため、わかりません。',
  'loading': '読みこみ中',
};
