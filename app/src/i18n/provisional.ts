// Strings the app needs that docs/PRODUCT.md has no row for yet. They follow the document's
// tone rules (the same test checks them) but were written by stream APP, not DESIGN. When a
// key gets a row in PRODUCT.md, delete it here: the generated table then takes over, and the
// test below fails if a key exists in both places.

export const provisionalEn = {
  // Singular forms: PRODUCT.md gives one form per string, which reads "1 messages" in English
  // and Spanish for a count of exactly one. Japanese has no plural, so it repeats the original.
  'me.count.one': '1 message',
  'safety.count.one': '1 message · {from}',
  'chats.row.meta.one': '1 message · {from}',
  'stat.none': 'Not enough messages to say.',
  'loading': 'Loading',
} as const;

export type ProvisionalKey = keyof typeof provisionalEn;

export const provisionalEs: Record<ProvisionalKey, string> = {
  'me.count.one': '1 mensaje',
  'safety.count.one': '1 mensaje · {from}',
  'chats.row.meta.one': '1 mensaje · {from}',
  'stat.none': 'No hay mensajes suficientes para saberlo.',
  'loading': 'Cargando',
};

export const provisionalJa: Record<ProvisionalKey, string> = {
  'me.count.one': '1件',
  'safety.count.one': '1件・{from}',
  'chats.row.meta.one': '1件・{from}',
  'stat.none': 'メッセージが少ないため、わかりません。',
  'loading': '読みこみ中',
};
