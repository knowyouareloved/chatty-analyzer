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
  // Everything on one day: one date, not a range from a day to the same day.
  'safety.count.day': '{n} messages · {from}',
  'chats.row.meta.day': '{n} messages · {from}',
  'unit.days.one': 'day',
  'progress.skipped.one': '1 line could not be read and was left out.',
  'chart.month.caption.one': 'Busiest month: {month}, 1 message.',
  'stat.none': 'Not enough messages to say.',
  'loading': 'Loading',
  // The report passed the check but the device refused to store it (storage full). PRODUCT.md
  // 8.12 has no row for this; asked on the board.
  'narr.err.not_saved.title': 'The report could not be saved on this device.',
  'narr.err.not_saved.body': 'Free up some space, or delete a chat you no longer need, then try again.',
  // Two reasons the checker gained after the copy was written (asked on the board).
  'narr.reject.stat_wrong_person': 'Gave one person’s number to the other',
  'narr.reject.quote_wrong_speaker': 'Said the wrong person wrote a message',
} as const;

export type ProvisionalKey = keyof typeof provisionalEn;

export const provisionalEs: Record<ProvisionalKey, string> = {
  'me.count.one': '1 mensaje',
  'safety.count.one': '1 mensaje · {from}',
  'chats.row.meta.one': '1 mensaje · {from}',
  'safety.count.day': '{n} mensajes · {from}',
  'chats.row.meta.day': '{n} mensajes · {from}',
  'unit.days.one': 'día',
  'progress.skipped.one': '1 línea no se pudo leer y se dejó fuera.',
  'chart.month.caption.one': 'Mes con más mensajes: {month}, 1.',
  'stat.none': 'No hay mensajes suficientes para saberlo.',
  'loading': 'Cargando',
  'narr.err.not_saved.title': 'El informe no se pudo guardar en este dispositivo.',
  'narr.err.not_saved.body': 'Libera espacio o borra un chat que ya no necesites, y vuelve a intentarlo.',
  'narr.reject.stat_wrong_person': 'Atribuía a una persona el número de la otra',
  'narr.reject.quote_wrong_speaker': 'Atribuía un mensaje a quien no lo escribió',
};

export const provisionalJa: Record<ProvisionalKey, string> = {
  'me.count.one': '1件',
  'safety.count.one': '1件・{from}',
  'chats.row.meta.one': '1件・{from}',
  'safety.count.day': '{n}件・{from}',
  'chats.row.meta.day': '{n}件・{from}',
  'unit.days.one': '日',
  'progress.skipped.one': '1行は読みとれなかったため、除外しました。',
  'chart.month.caption.one': 'いちばん多かった月：{month}（1件）',
  'stat.none': 'メッセージが少ないため、わかりません。',
  'loading': '読み込み中',
  'narr.err.not_saved.title': 'レポートをこの端末に保存できませんでした。',
  'narr.err.not_saved.body': '空き容量を増やすか、不要なトークを削除してから、もう一度お試しください。',
  'narr.reject.stat_wrong_person': '一方の数字を、もう一方のものとしていた',
  'narr.reject.quote_wrong_speaker': 'メッセージを書いた人を取り違えていた',
};
