// Strings the app needs that docs/PRODUCT.md has no row for yet. They follow the document's
// tone rules (the same test checks them) but were written by stream APP, not DESIGN. When a
// key gets a row in PRODUCT.md, delete it here: the generated table then takes over, and the
// test below fails if a key exists in both places.

export const provisionalEn = {
  'import.sample': 'Try the sample chat',
  'import.sample.meta': 'A made-up chat between two fictional people.',
  'stat.late': 'of messages sent between 22:00 and 02:00',
  'err.big.title': 'This file is too large.',
  'err.big.body': 'Export the chat again without media. Nothing was uploaded or saved.',
  'err.storage.title': 'RUMU cannot store anything in this browser.',
  'err.storage.body': 'Private windows often block on-device storage. Open RUMU in a normal window and try again.',
  'update.ready': 'A new version of RUMU is ready.',
  'update.reload': 'Reload',
  'offline.ready': 'RUMU now works offline.',
  'chart.table.show': 'Show as a table',
  'chart.col.month': 'Month',
  'chart.col.hour': 'Hour',
  'chart.col.total': 'Total',
  'notfound.title': 'There is nothing at this address.',
  'chats.sample': 'Sample',
  'nav.label': 'Main',
  'stat.starts.split': 'You {a} · {name} {b}',
  'stat.none': 'Not enough messages to say.',
  'settings.language.auto': 'Same as this device',
  'loading': 'Loading',
} as const;

export type ProvisionalKey = keyof typeof provisionalEn;

export const provisionalEs: Record<ProvisionalKey, string> = {
  'import.sample': 'Probar con el chat de ejemplo',
  'import.sample.meta': 'Un chat inventado entre dos personas ficticias.',
  'stat.late': 'de los mensajes, enviados entre las 22:00 y las 02:00',
  'err.big.title': 'Este archivo es demasiado grande.',
  'err.big.body': 'Vuelve a exportar el chat sin archivos. No se subió ni se guardó nada.',
  'err.storage.title': 'RUMU no puede guardar nada en este navegador.',
  'err.storage.body': 'Las ventanas privadas suelen bloquear el almacenamiento del dispositivo. Abre RUMU en una ventana normal e inténtalo de nuevo.',
  'update.ready': 'Hay una versión nueva de RUMU.',
  'update.reload': 'Recargar',
  'offline.ready': 'RUMU ya funciona sin conexión.',
  'chart.table.show': 'Ver como tabla',
  'chart.col.month': 'Mes',
  'chart.col.hour': 'Hora',
  'chart.col.total': 'Total',
  'notfound.title': 'No hay nada en esta dirección.',
  'chats.sample': 'Ejemplo',
  'nav.label': 'Principal',
  'stat.starts.split': 'Tú {a} · {name} {b}',
  'stat.none': 'No hay mensajes suficientes para saberlo.',
  'settings.language.auto': 'Igual que este dispositivo',
  'loading': 'Cargando',
};

export const provisionalJa: Record<ProvisionalKey, string> = {
  'import.sample': 'サンプルのトークで試す',
  'import.sample.meta': '架空の2人による、作りもののトークです。',
  'stat.late': '22:00から02:00のあいだに送られたメッセージの割合',
  'err.big.title': 'このファイルは大きすぎます。',
  'err.big.body': 'メディアなしでトーク履歴を書き出し直してください。何もアップロード・保存されていません。',
  'err.storage.title': 'このブラウザでは、RUMUはデータを保存できません。',
  'err.storage.body': 'プライベートウィンドウでは端末への保存ができないことがあります。通常のウィンドウでRUMUを開いて、もう一度お試しください。',
  'update.ready': 'RUMUの新しいバージョンがあります。',
  'update.reload': '再読みこみ',
  'offline.ready': 'RUMUはオフラインでも使えるようになりました。',
  'chart.table.show': '表で見る',
  'chart.col.month': '月',
  'chart.col.hour': '時間',
  'chart.col.total': '合計',
  'notfound.title': 'このアドレスには何もありません。',
  'chats.sample': 'サンプル',
  'nav.label': 'メイン',
  'stat.starts.split': 'あなた {a}・{name} {b}',
  'stat.none': 'メッセージが少ないため、わかりません。',
  'settings.language.auto': 'この端末と同じ',
  'loading': '読みこみ中',
};
