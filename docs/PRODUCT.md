# RUMU product spec

RUMU ("rizz up, money up") is a private texting coach that knows your actual chat.
This file is what an engineer builds from: who it is for, what it promises, what it refuses,
and the exact words on every screen in English, Spanish and Japanese. Sections 6 and 7 are
section 1 (import, overview, chats, settings); section 8 is section 2 (the full report and the
written report); section 9 is section 3 (the reply helper); section 10 is section 4 (starting, guides, history, data);
section 11 is what the iPhone app adds.

## 1. Who it is for

People of 18 to about 25 who are texting someone they like (talking stage, situationship, new
or long relationship) on WhatsApp, LINE, Instagram or Telegram, and who have at some point screenshotted a chat to a
friend and asked "what do I say?" or "am I reading this right?". They are comfortable with
apps, tired of subscriptions that shout, and protective of their chats.

Not for: anyone under 18, group chats, work chats, anyone looking for lines to pressure someone.

## 2. The promise

> RUMU reads the chat you actually had and tells you, with numbers, what is really going on,
> without the chat leaving your device.

Import, counting and the full report use no AI at all. The written report and the reply helper do, on
top of the same numbers, and only with what the person has seen and agreed to send.

## 3. Three things RUMU knows that screenshot-reply apps do not

| | A screenshot app sees | RUMU knows |
| --- | --- | --- |
| **Your voice** | the last few bubbles | how you actually text over months: length, rhythm, the words you use. So replies sound like you, not like a pickup line. |
| **This person** | nobody in particular | this one person's habits: when they write, how fast they answer, who starts. Advice fits them, not "girls" or "guys". |
| **Evidence** | a vibe | every claim points at the log: a count, a date, a month. If RUMU cannot show it, RUMU does not say it. |

## 4. Tone of voice

1. **Numbers first, then words.** Lead with the count, follow with one plain sentence.
2. **Honest, not harsh.** Say what the log shows. Never guess a feeling or a motive from a number.
3. **Plain words.** Write like a level-headed friend. No slang we would have to retire in a
   year, no "bestie", no exclamation marks, no emoji in the interface.
4. **Short.** Headlines under 8 words. One idea per sentence.
5. **"You" and "them".** Never "your crush", "your ex", "he", "she". RUMU does not know.
6. **Calm about problems.** Errors say what happened, that nothing was lost or sent, and what to do.
7. **Serious about safety.** The safety card has no jokes, no softening, no exclamation.
8. **Per language, not translated.** Spanish is written as in Spain, with "tú", and
   avoids gendering either person. Japanese uses polite です/ます with short sentences, no slang, no
   emoji, full-width punctuation, and "トーク" for a chat.

Formatting: numbers and dates come from `Intl` in the interface language (`11,739` / `11.739`
/ `11,739`; `10 Jan 2025` / `10 ene 2025` / `2025年1月10日`). Names from the chat are shown
exactly as exported and never translated.

## 5. Lines RUMU will not cross

- **No pressure, no manipulation.** No negging, jealousy plays, guilt, fake scarcity, "make
  them chase you", love-bombing scripts or ways around a boundary. Not in copy, not in later
  AI output, not as a paid tier.
- **No means no, and silence is an answer.** RUMU never coaches anyone past a "no", a block or
  a long silence. It can say the silence is there and how long it is.
- **18+.** An age gate on first run, and again, once, for anyone who confirmed another age before. The same
  line everywhere: the gate, the stop coach, the store. Nothing in the product is written for children.
- **Safety topics first and without jokes.** If the chat touches consent, sexual health,
  money or gambling, alcohol or drugs, control, or crisis, that card comes before every number
  and uses the plainest words we have.
- **The other person never consented.** So the minimum leaves the device. In section 1 that
  minimum is nothing: no upload, no analytics, no account, no fonts or scripts from other
  hosts. Two things can leave, each only after the person has seen it word for word and
  agreed: what the written report needs (8.10) and what a reply needs (9.4, and 9.7 for a picture).
  Everything else works without them.
- **No scores for people.** No "rizz score", no compatibility percentage, no ranking of the
  other person. Counts describe a conversation, not someone's worth.
- **No dark patterns.** No streak guilt, no countdown offers, no weekly subscription traps.
- **Delete means delete.** One action removes every chat and every number from the device.

## 6. Screens and copy

Flow: **first run → import → progress → which one is you → overview**, then the bottom
navigation: **Overview · Chats · Settings**. Keys are suggestions for the string table; the
words are exact. `{n}`, `{name}`, `{from}`, `{to}`, `{month}`, `{hour}` are filled in by the app.

A count that can be exactly 1 has a `.one` twin, so the app never prints "1 messages" (Japanese
has no plural and repeats the wording). A `.day` twin is for a range that starts and ends on the
same day: one date, not "10 Jan – 10 Jan". `loading` is spoken to screen readers while a screen
waits for the device's storage; it is never shown as a spinner with words.

Shared:

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `app.tagline` | Rizz up, money up. | Rizz up, money up. | Rizz up, money up. |
| `nav.overview` | Overview | Resumen | まとめ |
| `nav.chats` | Chats | Chats | トーク |
| `nav.settings` | Settings | Ajustes | 設定 |
| `common.you` | You | Tú | あなた |
| `common.them` | Them | La otra persona | 相手 |
| `common.cancel` | Cancel | Cancelar | キャンセル |
| `common.back` | Back | Atrás | 戻る |
| `unit.min` | min | min | 分 |
| `unit.days` | days | días | 日 |
| `unit.days.one` | day | día | 日 |
| `loading` | Loading | Cargando | 読み込み中 |

### 6.1 First run

Purpose: say what RUMU is in one breath, make the privacy promise before asking for anything,
and confirm age. Shown once; the answer is stored on the device. The button is always enabled:
pressing it with the box empty shows the error under the box and moves focus to the box.

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `first.headline` | See what your chat actually says. | Mira lo que tu chat dice de verdad. | そのトーク、数字で見てみよう。 |
| `first.lead` | RUMU gives you an honest read of a chat you export, numbers first, and helps you answer in your own voice. No account. | RUMU te da una lectura honesta de un chat que exportas, con los números por delante, y te ayuda a responder con tu propia voz. Sin cuenta. | 書き出したトークを数字で正直にふり返り、あなたらしい返信も一緒に考えます。アカウント登録はいりません。 |
| `promise.title` | What stays on this device | Lo que se queda en este dispositivo | この端末から出ないもの |
| `promise.read` | Your chat is read and counted here, on this device. RUMU sends nothing on its own. | Tu chat se lee y se cuenta aquí, en este dispositivo. RUMU no envía nada por su cuenta. | トークの読み込みも集計も、この端末の中で行います。RUMUが勝手に何かを送ることはありません。 |
| `promise.none` | No account, no analytics, no ads. | Sin cuenta, sin analíticas, sin anuncios. | アカウントも、アクセス解析も、広告もありません。 |
| `promise.other` | The other person never agreed to this. So their messages stay here too, unless you ask for a written report or a reply, see what would be sent, and agree. | La otra persona no ha dado permiso para esto. Por eso sus mensajes también se quedan aquí, salvo que pidas un informe escrito o una respuesta, veas qué se enviaría y lo aceptes. | 相手はこのことに同意していません。だから相手のメッセージも、ここから出しません。例外は、文章のレポートや返信の下書きを頼み、送る内容を確認して、あなたが同意したときだけです。 |
| `promise.delete` | You can delete everything at any time, in Settings. | Puedes borrarlo todo cuando quieras, en Ajustes. | 設定から、いつでもすべて削除できます。 |
| `age.check` | I am 18 or older. | Tengo 18 años o más. | 18歳以上です。 |
| `age.note` | RUMU is for people aged 18 and over. | RUMU es para personas de 18 años o más. | RUMUは18歳以上の方向けです。 |
| `age.again` | RUMU is now for people aged 18 and over, so it asks once more. Your chats are still on this device. | RUMU es ahora para personas de 18 años o más, así que te lo pregunta otra vez. Tus chats siguen en este dispositivo. | RUMUの対象が18歳以上になったため、もう一度確認します。トークはこの端末に残っています。 |
| `age.error` | Tick the box to confirm you are 18 or older. | Marca la casilla para confirmar que tienes 18 años o más. | 18歳以上であることを確認して、チェックを入れてください。 |
| `first.start` | Start | Empezar | はじめる |

### 6.2 Import

Purpose: get one export file (or pasted text) into the app with as little doubt as possible.
The picker is the main action; paste is the second; below them a list of the four apps opens the guides (10.2).

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `import.title` | Add a chat | Añade un chat | トークを追加 |
| `import.lead` | Export a chat from WhatsApp, LINE, Instagram or Telegram, then choose the file here. | Exporta un chat de WhatsApp, LINE, Instagram o Telegram y elige aquí el archivo. | WhatsApp、LINE、Instagram、Telegramのどれかでトークを書き出して、そのファイルを選んでください。 |
| `import.pick` | Choose a file | Elegir un archivo | ファイルを選ぶ |
| `import.pick.meta` | .zip, .txt or .json | .zip, .txt o .json | .zip、.txt、.json |
| `import.pick.drop` | or drop it here | o suéltalo aquí | ここにドロップしてもOK |
| `import.private` | The file is read on this device. Nothing is uploaded. | El archivo se lee en este dispositivo. No se sube nada. | ファイルはこの端末の中で読み込みます。アップロードはしません。 |
| `import.paste.open` | Paste the text instead | Pegar el texto | テキストを貼りつける |
| `import.paste.label` | Paste the exported chat | Pega el chat exportado | 書き出したトークを貼りつけ |
| `import.paste.hint` | Paste the whole export, starting from the first line. | Pega la exportación completa, desde la primera línea. | 最初の行から、全文を貼りつけてください。 |
| `import.paste.go` | Read this chat | Leer este chat | このトークを読み込む |
| `import.how.title` | How to export a chat | Cómo exportar un chat | トーク履歴の書き出し方 |

Errors (a `.banner--bad` above the picker; the picker stays usable):

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `err.notchat.title` | This does not look like a chat RUMU can read. | Esto no parece un chat que RUMU pueda leer. | RUMUで読み込めるトークではないようです。 |
| `err.notchat.body` | It reads exports from WhatsApp, LINE, Instagram and Telegram. Export the chat again and choose that file. | Lee exportaciones de WhatsApp, LINE, Instagram y Telegram. Vuelve a exportar el chat y elige ese archivo. | WhatsApp、LINE、Instagram、Telegramから書き出したファイルに対応しています。もう一度書き出して、そのファイルを選んでください。 |
| `err.zip.title` | There is no chat text inside this zip. | Este zip no contiene el texto del chat. | このzipには、トークのテキストが入っていません。 |
| `err.zip.body` | Export the chat again and choose the new file as it is, without opening it. | Vuelve a exportar el chat y elige el archivo nuevo tal cual, sin abrirlo. | トークを書き出し直して、新しいファイルを開かずにそのまま選んでください。 |
| `err.empty.title` | This file is empty. | Este archivo está vacío. | このファイルは空です。 |
| `err.group.title` | RUMU reads chats between two people. | RUMU lee chats entre dos personas. | RUMUは2人のトーク専用です。 |
| `err.group.body` | This one has {n} people. Group chats are not supported. | En este hay {n} personas. No funciona con chats de grupo. | このトークには{n}人います。グループトークには対応していません。 |
| `err.solo.body` | Only one person wrote in this chat, so there is nothing to compare. | En este chat solo escribió una persona, así que no hay nada que comparar. | このトークには1人分のメッセージしかないため、比べられません。 |
| `err.read.title` | This file could not be read. | No se pudo leer este archivo. | ファイルを読み込めませんでした。 |
| `err.read.body` | Nothing was uploaded or saved. Try again, or export the chat once more. | No se subió ni se guardó nada. Inténtalo de nuevo o vuelve a exportar el chat. | 何もアップロード・保存されていません。もう一度試すか、トーク履歴を書き出し直してください。 |
| `err.save.title` | This chat could not be saved on your device. | No se pudo guardar este chat en tu dispositivo. | このトークを端末に保存できませんでした。 |
| `err.save.body` | Free up some space, or delete a chat you no longer need. | Libera espacio o borra un chat que ya no necesites. | 空き容量を増やすか、不要なトークを削除してください。 |

### 6.3 Progress

Purpose: show that work is happening on the device and how far it is. One progress stroke,
three steps, a live message count. Announce step changes politely (`aria-live="polite"`), not
every count. Cancel returns to import and keeps nothing.

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `progress.title` | Reading your chat | Leyendo tu chat | トークを読み込んでいます |
| `progress.step.open` | Opening the file | Abriendo el archivo | ファイルを開く |
| `progress.step.read` | Reading the messages | Leyendo los mensajes | メッセージを読む |
| `progress.step.count` | Counting | Haciendo las cuentas | 数える |
| `progress.count` | {n} messages so far | {n} mensajes hasta ahora | これまでに{n}件 |
| `progress.note` | This happens on your device. Long chats take a few seconds. | Todo pasa en tu dispositivo. Los chats largos tardan unos segundos. | すべてこの端末の中で処理しています。長いトークは数秒かかります。 |
| `progress.skipped` | {n} lines could not be read and were left out. | {n} líneas no se pudieron leer y se dejaron fuera. | {n}行は読みとれなかったため、除外しました。 |
| `progress.skipped.one` | 1 line could not be read and was left out. | 1 línea no se pudo leer y se dejó fuera. | 1行は読みとれなかったため、除外しました。 |

### 6.4 Which one is you

Purpose: learn which participant is the user so every later number says "you" and "them"
correctly. Two `.choice` rows, most active first, nothing preselected, unless the file itself tells:
one name that is in every chat of an Instagram or Telegram file is its owner's, and `me.owner` says
why it is already chosen. If the parser could not
decide the date order (`dateOrderDecided === false`), the same screen asks that too, with a
`.seg`, preselected to the parser's guess.

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `me.title` | Which one is you? | ¿Cuál eres tú? | あなたはどちらですか？ |
| `me.lead` | So RUMU gets “you” and “them” the right way round. | Para que RUMU sepa quién eres tú y quién es la otra persona. | 「あなた」と「相手」を正しく表示するために使います。 |
| `me.owner` | Already chosen, because this name is in every chat of that file. Change it if it is not you. | Ya está elegido, porque este nombre aparece en todos los chats de ese archivo. Cámbialo si no eres tú. | ファイル内のすべてのトークに出てくる名前なので、先に選んであります。違う場合は変更してください。 |
| `me.again` | If you choose the other person, the chat is counted again, and its report, drafts and agreements are deleted. They had you the wrong way round. | Si eliges a la otra persona, el chat se vuelve a contar y se borran su informe, sus borradores y sus permisos. Estaban hechos al revés. | もう一方を選ぶと、トークを数え直します。レポート、下書き、同意の記録は、立場が逆のまま作られたものなので削除されます。 |
| `overview.me` | You are {name} in this chat. | En este chat eres {name}. | このトークの「あなた」は{name}です。 |
| `overview.me.change` | Change | Cambiar | 変更 |
| `me.count` | {n} messages | {n} mensajes | {n}件 |
| `me.count.one` | 1 message | 1 mensaje | 1件 |
| `me.error` | Choose one to continue. | Elige una opción para continuar. | どちらかを選んでください。 |
| `me.go` | See the numbers | Ver los números | 数字を見る |
| `dates.title` | How are the dates written? | ¿Cómo están escritas las fechas? | 日付の並びはどちらですか？ |
| `dates.lead` | This file does not make it clear, and the numbers depend on it. | El archivo no lo deja claro, y los números dependen de ello. | このファイルからは判別できませんでした。集計結果に関わります。 |
| `dates.dmy` | Day first (31/12) | Día primero (31/12) | 日/月（31/12） |
| `dates.mdy` | Month first (12/31) | Mes primero (12/31) | 月/日（12/31） |

### 6.5 Overview

Purpose: the honest read. Order is fixed: **safety card (if any flags) → headline numbers →
messages per month → time of day → footnote.** Heading is the pair of names and the date range.

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `overview.heading` | You and {name} | Tú y {name} | あなたと{name} |
| `overview.range` | {from} – {to} | {from} – {to} | {from}〜{to} |
| `stat.messages` | messages | mensajes | メッセージ |
| `stat.share` | You {a}% · {name} {b}% | Tú {a} % · {name} {b} % | あなた {a}%・{name} {b}% |
| `stat.days` | days with messages | días con mensajes | やりとりした日数 |
| `stat.streak` | longest streak | racha más larga | 最長の連続日数 |
| `stat.silence` | longest silence | silencio más largo | いちばん長い沈黙 |
| `stat.reply.you` | your typical reply time | lo que sueles tardar en responder | あなたのふだんの返信時間 |
| `stat.reply.them` | their typical reply time | lo que suele tardar en responder | 相手のふだんの返信時間 |
| `stat.starts` | conversations started | conversaciones iniciadas | 会話を始めた回数 |
| `stat.record` | busiest day, {date} | día con más mensajes, {date} | いちばん多かった日（{date}） |
| `stat.none` | Not enough messages to say. | No hay mensajes suficientes para saberlo. | メッセージが少ないため、わかりません。 |
| `chart.month.title` | Messages per month | Mensajes por mes | 月ごとのメッセージ数 |
| `chart.month.caption` | Busiest month: {month}, {n} messages. | Mes con más mensajes: {month}, {n}. | いちばん多かった月：{month}（{n}件） |
| `chart.month.caption.one` | Busiest month: {month}, 1 message. | Mes con más mensajes: {month}, 1. | いちばん多かった月：{month}（1件） |
| `chart.month.alt` | Bar chart of messages per month from {from} to {to}, you and {name}. The highest is {month} with {n}. | Gráfico de barras de mensajes por mes, de {from} a {to}, tú y {name}. El máximo es {month}, con {n}. | {from}から{to}までの月ごとのメッセージ数の棒グラフ（あなたと{name}）。最多は{month}の{n}件。 |
| `chart.hour.title` | Time of day | Hora del día | 時間帯 |
| `chart.hour.caption` | Most messages around {hour}. | La mayoría de los mensajes, hacia las {hour}. | いちばん多いのは{hour}ごろ。 |
| `chart.hour.alt` | Bar chart of messages by hour of the day, you and {name}. The highest is {hour}. | Gráfico de barras de mensajes por hora del día, tú y {name}. El máximo es a las {hour}. | 時間帯ごとのメッセージ数の棒グラフ（あなたと{name}）。最多は{hour}。 |
| `overview.footnote` | These are counts from the log, not a verdict. | Son recuentos del chat, no un veredicto. | これはトークの記録を数えたものです。良し悪しの判定ではありません。 |
| `overview.empty.title` | Nothing to show yet. | Todavía no hay nada que mostrar. | まだ表示するものがありません。 |
| `overview.empty.body` | Add a chat to see its numbers. | Añade un chat para ver sus números. | トークを追加すると、数字が見られます。 |

"Typical" is the median (`reply_median_min`). Never show an average under that label.

**The safety-first card.** Shown when `findSafetyFlags` returns anything; always the first
thing on the overview; cannot be dismissed; `.card--warn`, `role="region"` with its title as
the label. One row per flag: topic, count, first and last date. No excerpts in section 1.
The crisis line is added only when the `crisis` flag is present.

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `safety.label` | Read this first | Lee esto primero | はじめに読んでください |
| `safety.title` | Parts of this chat deserve to be taken seriously. | Hay partes de este chat que conviene tomarse en serio. | このトークには、大切に扱いたい内容があります。 |
| `safety.body` | RUMU found messages that mention the topics below. It only matches words, so it can be wrong. It is not judging you or them. | RUMU encontró mensajes que mencionan estos temas. Solo compara palabras, así que puede equivocarse. No te juzga a ti ni a la otra persona. | 下のテーマにふれるメッセージが見つかりました。言葉の一致で探しているだけなので、まちがうこともあります。あなたや相手を評価するものではありません。 |
| `safety.flag.consent` | Consent | Consentimiento | 同意 |
| `safety.flag.sexual_health` | Sexual health | Salud sexual | 性の健康 |
| `safety.flag.gambling_money` | Money and gambling | Dinero y apuestas | お金・ギャンブル |
| `safety.flag.substances` | Alcohol and drugs | Alcohol y drogas | お酒・薬物 |
| `safety.flag.control` | Control and checking up | Control y vigilancia | 束縛・監視 |
| `safety.flag.crisis` | Crisis and self-harm | Crisis y autolesiones | つらい気持ち・自傷 |
| `safety.flag.loss` | Loss and hard news | Pérdidas y malas noticias | 別れ・つらい知らせ |
| `safety.count` | {n} messages · {from} – {to} | {n} mensajes · {from} – {to} | {n}件・{from}〜{to} |
| `safety.count.one` | 1 message · {from} | 1 mensaje · {from} | 1件・{from} |
| `safety.count.day` | {n} messages · {from} | {n} mensajes · {from} | {n}件・{from} |
| `safety.crisis` | If this is about wanting to hurt yourself, talk to someone today: a person you trust or a crisis line where you live. | Si se trata de ganas de hacerte daño, habla con alguien hoy: una persona de confianza o una línea de ayuda de donde vives. | 自分を傷つけたい気持ちがあるなら、今日のうちに、信頼できる人か相談窓口に話してみてください。 |
| `safety.emergency` | If anyone is in danger right now, call your local emergency number. | Si alguien está en peligro ahora mismo, llama al número de emergencias de tu zona. | いま危険な状況なら、ためらわずに緊急通報の番号に電話してください。 |

### 6.6 Chats

Purpose: every chat stored on this device, newest import first; tap one to open its overview.

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `chats.title` | Chats | Chats | トーク |
| `chats.local` | Stored on this device only. | Guardados solo en este dispositivo. | この端末にだけ保存されています。 |
| `chats.row.meta` | {n} messages · {from} – {to} | {n} mensajes · {from} – {to} | {n}件・{from}〜{to} |
| `chats.row.meta.one` | 1 message · {from} | 1 mensaje · {from} | 1件・{from} |
| `chats.row.meta.day` | {n} messages · {from} | {n} mensajes · {from} | {n}件・{from} |
| `chats.add` | Add a chat | Añadir un chat | トークを追加 |
| `chats.empty.title` | No chats yet. | Todavía no hay chats. | まだトークがありません。 |
| `chats.empty.body` | Add one. It stays on this device. | Añade uno. Se queda en este dispositivo. | 追加したトークは、この端末にだけ保存されます。 |
| `chats.delete` | Delete this chat | Borrar este chat | このトークを削除 |
| `chats.delete.title` | Delete this chat? | ¿Borrar este chat? | このトークを削除しますか？ |
| `chats.delete.body` | The chat, its numbers, and any written report or replies made from it will be removed from this device. This cannot be undone. | El chat, sus números y los informes o respuestas que hayan salido de él se eliminarán de este dispositivo. No se puede deshacer. | トークと集計結果、そこから作ったレポートと返信の下書きが、この端末から消えます。元に戻せません。 |
| `chats.delete.yes` | Delete chat | Borrar chat | 削除する |
| `chats.delete.no` | Keep it | Conservarlo | 残しておく |

(The three `chats.delete.*` strings are for a per-chat delete if the app offers one in
section 1; the contract only requires delete-everything.)

### 6.7 Settings

Purpose: the promise again, language, and the one destructive action. Delete-everything opens
a `.dialog`; focus starts on the keep button; the destructive button is `.btn--danger`.

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `settings.title` | Settings | Ajustes | 設定 |
| `settings.language` | Language | Idioma | 言語 |
| `settings.data` | Your data | Tus datos | データ |
| `settings.stored` | {n} chats on this device | {n} chats en este dispositivo | この端末に{n}件のトーク |
| `settings.stored.one` | 1 chat on this device | 1 chat en este dispositivo | この端末に1件のトーク |
| `settings.stored.none` | No chats on this device | Ningún chat en este dispositivo | この端末にトークはありません |
| `settings.delete` | Delete everything | Borrar todo | すべて削除 |
| `settings.delete.meta` | Removes every chat, number, written report and reply from this device. | Elimina de este dispositivo todos los chats, números, informes escritos y respuestas. | すべてのトーク、集計結果、文章のレポート、返信の下書きを、この端末から消します。 |
| `settings.delete.title` | Delete everything? | ¿Borrar todo? | すべて削除しますか？ |
| `settings.delete.body` | Every chat, number, written report and reply will be removed from this device. This cannot be undone. | Se eliminarán de este dispositivo todos los chats, números, informes escritos y respuestas. No se puede deshacer. | すべてのトーク、集計結果、文章のレポート、返信の下書きがこの端末から消えます。元に戻せません。 |
| `settings.delete.yes` | Delete everything | Borrar todo | すべて削除 |
| `settings.delete.no` | Keep my chats | Conservar mis chats | 残しておく |
| `settings.delete.done` | Everything was deleted. | Se borró todo. | すべて削除しました。 |
| `settings.delete.left.title` | Your chats were deleted. What was shared into RUMU was not. | Tus chats se borraron. Lo que se compartió con RUMU, no. | トークは削除しました。RUMUに共有されたものは、まだ残っています。 |
| `settings.delete.left.body` | A file, picture or text from another app is still waiting on this phone and could not be deleted. Open RUMU again and throw it away when RUMU offers it. If that does not work either, delete the app: it goes with it. | Un archivo, una imagen o un texto de otra app sigue esperando en este teléfono y no se pudo borrar. Vuelve a abrir RUMU y descártalo cuando te lo ofrezca. Si tampoco funciona, elimina la app: desaparecerá con ella. | ほかのアプリから共有されたファイル、画像、またはテキストが、このスマホに残っていて、削除できませんでした。RUMUを開き直し、表示されたら「破棄する」を選んでください。それでも消えないときは、アプリを削除すると一緒に消えます。 |
| `settings.delete.fail` | That could not be deleted. Close other RUMU tabs and try again. | No se pudo borrar. Cierra las demás pestañas de RUMU e inténtalo de nuevo. | 削除できませんでした。ほかのタブでRUMUを開いている場合は閉じて、もう一度お試しください。 |
| `settings.about` | About | Acerca de | このアプリについて |
| `settings.version` | Version {v} | Versión {v} | バージョン {v} |
| `settings.age` | For ages 18 and over | A partir de 18 años | 18歳以上対象 |

Language names in the switch are never translated: `English`, `Español`, `日本語`. The first
language is the browser's if it is one of the three, otherwise English.

### 6.8 Added for the app (asked on the board)

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `nav.label` | Main | Principal | メイン |
| `import.sample` | Try the sample chat | Probar con el chat de ejemplo | サンプルのトークで試す |
| `import.sample.meta` | A made-up chat between two fictional people. | Un chat inventado entre dos personas ficticias. | 架空の2人による、作りもののトークです。 |
| `chats.sample` | Sample | Ejemplo | サンプル |
| `stat.late` | of messages sent between 10 pm and 2 am | de los mensajes se enviaron entre las 22:00 y las 2:00 | 夜10時〜深夜2時のメッセージの割合 |
| `stat.starts.split` | You {a} · {name} {b} | Tú {a} · {name} {b} | あなた {a}・{name} {b} |
| `chart.table.show` | Show as a table | Ver como tabla | 表で見る |
| `chart.table.hide` | Hide the table | Ocultar la tabla | 表を閉じる |
| `chart.col.month` | Month | Mes | 月 |
| `chart.col.hour` | Hour | Hora | 時間 |
| `chart.col.total` | Total | Total | 合計 |
| `err.big.title` | This file is too large. | Este archivo es demasiado grande. | ファイルが大きすぎます。 |
| `err.big.body` | RUMU reads a .zip up to 256 MB and other files up to 64 MB. Export the chat again without media. | RUMU lee archivos .zip de hasta 256 MB y otros de hasta 64 MB. Vuelve a exportar el chat sin archivos. | 読み込めるのは、.zipは256MBまで、ほかのファイルは64MBまでです。メディアなしでトーク履歴を書き出し直してください。 |
| `err.storage.title` | RUMU cannot store anything in this browser. | RUMU no puede guardar nada en este navegador. | このブラウザでは、RUMUはデータを保存できません。 |
| `err.storage.body` | Private browsing blocks storage on the device. Open RUMU in a normal window and try again. | La navegación privada bloquea el almacenamiento en el dispositivo. Abre RUMU en una ventana normal e inténtalo de nuevo. | プライベートブラウズでは端末に保存できません。通常のウィンドウでRUMUを開いて、もう一度お試しください。 |
| `update.ready` | A new version of RUMU is ready. | Hay una versión nueva de RUMU. | RUMUの新しいバージョンがあります。 |
| `update.reload` | Reload | Recargar | 再読み込み |
| `offline.ready` | RUMU now works offline. | RUMU ya funciona sin conexión. | オフラインでも使えるようになりました。 |
| `notfound.title` | There is nothing at this address. | No hay nada en esta dirección. | このアドレスには何もありません。 |
| `notfound.go` | Go to the overview | Ir al resumen | 「まとめ」へ戻る |

Notes: the progress screen's cancel button is `common.cancel`. The late-night tile shows a
percentage as its value and `stat.late` as its label; late night is hours 22, 23, 0 and 1, as
in the Python reference. The sample chat is always marked with `chats.sample` so it is never
mistaken for a real one. The update and offline messages are neutral `.banner`s
(`role="status"`), never a blocking dialog.

## 7. What RUMU does not have

No account, no sync, no sharing of a report, no notifications, no excerpts of flagged messages on
the safety card. None of these is hinted at in the interface: no "coming soon".

## 8. Section 2: the full report and the written report

Same table format, same rules. Two things a person can now open from the overview: the **full
report** (every number and chart, worked out on the device, always available) and the **written
report** (text by a language model, only after the person has seen and agreed to exactly what is
sent). Neither is a tab.

Holes: `{a}` is always yours and `{b}` always theirs; `{name}` is the other person's name as
shown; `{who}` is `common.you` or their name; `{n}` is a count already formatted by `Intl`.
A percentage hole takes the bare number: the sign is in the text, because Spanish puts a space
before it. A key ending in `.one` replaces its plural when the count is exactly 1.

### 8.1 The full report

Purpose: every number in the chat, in four short screens instead of one long one. The overview
ends with `report.title`: a list of the four screens, then the written report as a list of its own,
so that `report.lead` ("counted on this device") never seems to cover text an AI wrote. On every
report screen: the back arrow goes to the overview; if the chat has safety flags, one line
(`report.safety`) links back to the card, above the first chart; the foot links to the previous
and next screen by name.

| Screen | Title | Sections, in order |
| --- | --- | --- |
| balance | `report.balance` | who writes more (8.2), who starts (8.3) |
| rhythm | `report.rhythm` | when you talk (8.4), streaks and silences (8.5) |
| warmth | `report.warmth` | warmth over time (8.6), who says what (8.7) |
| words | `report.words` | words, emoji, longest messages, calls (8.8) |

A section is: title, one line saying what is counted, the main fact as a sentence, the chart, the
table. One with too little data keeps its title and says so in `report.thin.*`; it is never
silently missing.

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `report.title` | The full report | El informe completo | くわしいレポート |
| `report.balance` | Balance | Equilibrio | バランス |
| `report.balance.meta` | Who writes more, who starts | Quién escribe más, quién empieza | どちらがよく書くか、話しかけるか |
| `report.rhythm` | Rhythm | Ritmo | リズム |
| `report.rhythm.meta` | Hours, days, streaks and silences | Horas, días, rachas y silencios | 時間帯、曜日、連続日数、沈黙 |
| `report.warmth` | Warmth | Cariño | 愛情表現 |
| `report.warmth.meta` | Affection by month, who says what | El cariño mes a mes, quién dice qué | 月ごとの変化、よく言うフレーズ |
| `report.words` | Words | Palabras | 言葉 |
| `report.words.meta` | Top words, emoji, longest messages, calls | Palabras, emojis, mensajes más largos, llamadas | よく使う言葉、絵文字、長いメッセージ、通話 |
| `report.pager` | More of the report | Más del informe | レポートの続き |
| `report.safety` | This chat touches serious topics. Read that first. | Este chat toca temas serios. Lee eso primero. | このトークには、大切に扱いたい内容があります。先にお読みください。 |
| `report.lead` | Everything here was counted on this device. | Todo esto se contó en este dispositivo. | ここにある数字は、すべてこの端末の中で数えたものです。 |
| `report.textonly` | Text messages only. Photos, voice notes and calls are not counted here. | Solo mensajes de texto. Aquí no cuentan fotos, notas de voz ni llamadas. | テキストメッセージだけを数えています。写真、ボイスメッセージ、通話は含みません。 |
| `report.thin.title` | Not enough messages for this chart. | No hay mensajes suficientes para este gráfico. | メッセージが少ないため、グラフを表示できません。 |
| `report.thin.body` | With so few, the picture would say more than the chat does. | Con tan pocos, el gráfico diría más de lo que dice el chat. | この件数でグラフにすると、実際以上の意味があるように見えてしまいます。 |
| `chart.col.day` | Day | Día | 曜日 |
| `chart.col.times` | Times | Veces | 回数 |
| `chart.col.from` | Last message before | Último mensaje antes | 直前のメッセージ |
| `chart.col.to` | Next message | Mensaje siguiente | 次のメッセージ |
| `chart.col.days` | Quiet days | Días sin mensajes | 空いた日数 |

### 8.2 Who writes more

Text messages only (`totals.text`, `monthly[m].count`). Shares are whole numbers that add up to
100: round yours, theirs is the rest.

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `share.title` | Who writes more | Quién escribe más | よく書いているのはどちら？ |
| `share.explain` | How the text messages split between the two of you. | Cómo se reparten los mensajes de texto entre las dos personas. | テキストメッセージの数を、2人で分けて見た割合です。 |
| `share.fact` | You wrote {a}% of the messages and {name} wrote {b}%. | Tú escribiste el {a} % de los mensajes y {name}, el {b} %. | メッセージの{a}%があなた、{b}%が{name}です。 |
| `share.month.title` | Your share, month by month | Tu porcentaje, mes a mes | 月ごとの割合 |
| `share.month.explain` | Each bar is one month. The line marks half and half. | Cada barra es un mes. La línea marca la mitad. | 棒1本が1か月分です。線は半分ずつの位置を示します。 |
| `share.month.caption` | Your share was highest in {high} ({top}%) and lowest in {low} ({bottom}%). | Tu porcentaje fue mayor en {high} ({top} %) y menor en {low} ({bottom} %). | あなたの割合がいちばん高かったのは{high}（{top}%）、低かったのは{low}（{bottom}%）です。 |
| `share.month.alt` | Bar chart of how the text messages split between you and {name} each month, from {from} to {to}. Your share was highest in {high}, {top}%, and lowest in {low}, {bottom}%. | Gráfico de barras de cómo se reparten los mensajes de texto entre tú y {name} cada mes, de {from} a {to}. Tu porcentaje fue mayor en {high}, {top} %, y menor en {low}, {bottom} %. | {from}から{to}まで、あなたと{name}のテキストメッセージの割合を月ごとに示した棒グラフ。あなたの割合は{high}が最も高く{top}%、{low}が最も低く{bottom}%。 |

In `share.month.*`, `{top}` and `{bottom}` are both your own share: in the month `{high}` and in the month `{low}`.

### 8.3 Who starts

`totals.initiations` and `monthly[m].init`: a message after more than 4 hours of silence starts
a conversation. "Started more often" compares the two counts month by month; a tied month goes
to neither, so the two numbers may add up to less than the number of months.

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `starts.title` | Who starts | Quién empieza | 話しかけるのはどちら？ |
| `starts.explain` | A conversation starts with the first message after more than 4 hours of silence. | Una conversación empieza con el primer mensaje tras más de 4 horas de silencio. | 4時間を超えて間が空いたあとの最初のメッセージを、会話の始まりとして数えます。 |
| `starts.fact` | Of {n} conversations, you started {a} and {name} started {b}. | De {n} conversaciones, tú empezaste {a} y {name}, {b}. | {n}回の会話のうち、あなたから始めたのは{a}回、{name}からは{b}回です。 |
| `starts.none` | There is only one conversation in this chat, so there is nothing to compare yet. | En este chat solo hay una conversación, así que todavía no hay nada que comparar. | 会話がまだ1回だけなので、比べられません。 |
| `starts.month.title` | Who starts, month by month | Quién empieza, mes a mes | 月ごとの話しかけた回数 |
| `starts.month.explain` | How many conversations each of you started. | Cuántas conversaciones empezó cada persona. | それぞれが会話を始めた回数です。 |
| `starts.month.caption` | Out of {n} months, you started more often in {a} and {name} in {b}. | De {n} meses, tú empezaste más veces en {a} y {name}, en {b}. | {n}か月のうち、あなたのほうが多かったのは{a}か月、{name}のほうが多かったのは{b}か月です。 |
| `starts.month.alt` | Bar chart of conversations started each month from {from} to {to}, you and {name}. Out of {n} months, you started more often in {a} and {name} in {b}. | Gráfico de barras de las conversaciones iniciadas cada mes, de {from} a {to}, tú y {name}. De {n} meses, tú empezaste más veces en {a} y {name}, en {b}. | {from}から{to}まで、あなたと{name}が会話を始めた回数を月ごとに示した棒グラフ。{n}か月のうち、あなたのほうが多かったのは{a}か月、{name}のほうが多かったのは{b}か月。 |

### 8.4 When you talk

Three charts: hour of the day (`chart.hour.*`), day of the week (below), messages per month
(`chart.month.*`). All three count text messages (the weekday chart uses `derived.weekdays`, the
same messages as the hour chart), while the headline number counts everything; so `report.textonly`
goes under the hour and month charts and `rhythm.week.explain` says it for the weekday chart.
`rhythm.week.explain.all` is only for numbers stored by section 1 that could not be counted again:
those know a total per day, of every kind of message, and nothing per person. The late-night share
keeps `stat.late`.
Weekday names come from `Intl` (`weekday: 'long'`); the week starts on Monday in all three
languages.

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `rhythm.week.title` | Day of the week | Día de la semana | 曜日 |
| `rhythm.week.explain` | Text messages, by the day of the week they were sent. | Mensajes de texto, según el día de la semana en que se enviaron. | テキストメッセージを、送った曜日ごとに数えています。 |
| `rhythm.week.explain.all` | Every message in the chat, by the day it was sent. | Todos los mensajes del chat, según el día en que se enviaron. | すべてのメッセージを、送った曜日ごとに数えています。 |
| `rhythm.week.caption` | Busiest day: {day}, {n} messages. | Día con más mensajes: {day}, {n}. | いちばん多い曜日：{day}（{n}件） |
| `rhythm.week.alt` | Bar chart of messages by day of the week, you and {name}. The highest is {day} with {n}. | Gráfico de barras de mensajes por día de la semana, tú y {name}. El máximo es el {day}, con {n}. | 曜日ごとのメッセージ数の棒グラフ（あなたと{name}）。最多は{day}の{n}件。 |

### 8.5 Streaks and silences

The tiles reuse `stat.days`, `stat.streak`, `stat.silence` and `stat.record`; the lines below say
what each one counts. A silence is described, never interpreted: no "they were ignoring you".

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `quiet.title` | Streaks and silences | Rachas y silencios | 連続日数と沈黙 |
| `active.explain` | Days with at least one message from either of you, out of {n} days in all. | Días con al menos un mensaje de cualquiera de las dos personas, de {n} días en total. | 全{n}日のうち、どちらかが1件以上メッセージを送った日の数です。 |
| `streak.explain` | The most days in a row with at least one message. | El mayor número de días seguidos con al menos un mensaje. | メッセージが1件以上ある日が、いちばん長く続いた日数です。 |
| `silence.explain` | The most full days in a row without a message from either of you. | El mayor número de días completos seguidos sin ningún mensaje. | どちらからもメッセージがない日が、いちばん長く続いた日数です。 |
| `silence.fact` | The last message before it was on {from}, the next one on {to}. | El último mensaje antes fue el {from} y el siguiente, el {to}. | 直前のメッセージは{from}、次のメッセージは{to}でした。 |
| `silence.none` | There has not been a single full day without a message. | No ha habido ni un solo día completo sin mensajes. | メッセージのない日は、1日もありませんでした。 |
| `silence.list.title` | The longest silences | Los silencios más largos | 長かった沈黙 |
| `silence.you` | You wrote first afterwards | Después escribiste tú primero | そのあと先に送ったのはあなた |
| `silence.them` | {name} wrote first afterwards | Después escribió primero {name} | そのあと先に送ったのは{name} |

### 8.6 Warmth over time

`monthly[m].affection` plus, when present, `ja.monthly[m].affection`. The section says what is
matched, because "warmth" is a bigger word than the thing being counted. Never write that
someone "loves you less": the chart counts sentences, not feelings.

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `warmth.title` | Warmth over time | El cariño, mes a mes | 愛情表現のうつりかわり |
| `warmth.explain` | Messages that say “I love you”, or something very close to it. | Mensajes que dicen “te quiero”, o algo muy parecido. | 「大好き」「愛してる」など、好意をはっきり伝えるメッセージの数です。 |
| `warmth.total` | In the whole chat: you {a}, {name} {b}. | En todo el chat: tú {a}, {name} {b}. | 全体では、あなた{a}件、{name}{b}件です。 |
| `warmth.caption` | Most in one month: {month}, {n} messages. | El mes con más: {month}, {n} mensajes. | いちばん多かった月：{month}（{n}件） |
| `warmth.caption.one` | Most in one month: {month}, 1 message. | El mes con más: {month}, 1 mensaje. | いちばん多かった月：{month}（1件） |
| `warmth.alt` | Line chart of affectionate messages per month from {from} to {to}, you and {name}. In the whole chat: you {a}, {name} {b}. The highest month is {month} with {n}. | Gráfico de líneas de mensajes de cariño por mes, de {from} a {to}, tú y {name}. En todo el chat: tú {a}, {name} {b}. El mes con más es {month}, con {n}. | {from}から{to}まで、愛情表現のあるメッセージ数を月ごとに示した折れ線グラフ（あなたと{name}）。全体では、あなた{a}件、{name}{b}件。最多は{month}の{n}件。 |
| `warmth.counts` | What counts: “I love you”, “ily”, “te quiero”, “te amo”, “je t’aime”, “大好き”, “愛してる” and close variants. | Qué cuenta: “te quiero”, “te amo”, “te adoro”, “I love you”, “ily”, “je t’aime”, “大好き”, “愛してる” y variantes cercanas. | 数えている言葉：「大好き」「愛してる」「好きだよ」「I love you」「ily」「te quiero」「te amo」「je t’aime」と、それに近い書き方。 |
| `warmth.note` | People show warmth in many other ways. A low count is not proof of anything. | El cariño se muestra de muchas otras formas. Un número bajo no demuestra nada. | 好意の伝え方は、言葉だけではありません。少ないからといって、何かが決まるわけではありません。 |
| `warmth.none.title` | None of these words appear in this chat. | Ninguna de estas palabras aparece en este chat. | このトークには、これらの言葉は出てきません。 |
| `warmth.none.body` | That tells you which words were used, not how anyone feels. | Eso dice qué palabras se usaron, no lo que siente nadie. | わかるのは使われた言葉だけです。気持ちまではわかりません。 |

### 8.7 Who says what (the phrase ledger)

One row per phrase from `lexicon` (and `ja.lexicon`), most used first, phrases nobody used left
out, 8 rows before "show all". A message counts once per phrase however often it repeats it.

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `ledger.title` | Who says what | Quién dice qué | よく言うのはどちら？ |
| `ledger.explain` | How many messages contain each phrase, spelling variants included. | Cuántos mensajes contienen cada frase, con sus variantes. | それぞれのフレーズが入ったメッセージの数です。書き方の違いもまとめています。 |
| `ledger.alt` | Paired bars for {n} phrases, you and {name}. The most used is “{phrase}”: you {a}, {name} {b}. | Barras en pares para {n} frases, tú y {name}. La más usada es “{phrase}”: tú {a}, {name} {b}. | {n}個のフレーズを、あなたと{name}で比べた棒グラフ。最も多いのは「{phrase}」で、あなた{a}件、{name}{b}件。 |
| `ledger.only.you` | only you | solo tú | あなただけ |
| `ledger.only.them` | only {name} | solo {name} | {name}だけ |
| `ledger.more` | Show all {n} phrases | Ver las {n} frases | {n}個すべて見る |
| `ledger.less` | Show fewer | Ver menos | 少なく表示 |
| `ledger.none` | None of the phrases RUMU knows appear in this chat. | En este chat no aparece ninguna de las frases que RUMU conoce. | RUMUが数えているフレーズは、このトークには出てきません。 |

Names for the reference's labels, because "sorry" also counts "perdón" and "lo siento". The key
for each `lexicon` label: `baby / babe` → `phrase.baby`, `mi amor / amor` → `phrase.amor`,
`guapa / guapo` → `phrase.guapa`, `proud of you` → `phrase.proud`, `miss you` → `phrase.miss`,
`goodnight` → `phrase.goodnight`, `sorry` → `phrase.sorry`, `not that deep` → `phrase.deep`,
`u hate me` → `phrase.hate`, `wya` → `phrase.wya`, `are you mad` → `phrase.mad`,
`bruh` → `phrase.bruh`, `haha / lol` → `phrase.haha`, `jaja` → `phrase.jaja`. Labels from
`ja.lexicon` are shown as they are, with `lang="ja"`, in every interface language.

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `phrase.baby` | baby, babe | baby, bebé | baby, babe |
| `phrase.amor` | amor | amor, amorcito | amor |
| `phrase.guapa` | guapa, guapo | guapa, guapo | guapa, guapo |
| `phrase.proud` | proud of you | estoy orgulloso/a de ti | proud of you |
| `phrase.miss` | miss you | te echo de menos, te extraño | miss you |
| `phrase.goodnight` | goodnight | buenas noches | goodnight, gn |
| `phrase.sorry` | sorry | perdón, lo siento | sorry |
| `phrase.deep` | not that deep | no es para tanto | not that deep |
| `phrase.hate` | you hate me | me odias | you hate me |
| `phrase.wya` | where are you | dónde estás | where are you, wya |
| `phrase.mad` | are you mad | te enojaste | are you mad |
| `phrase.bruh` | bruh | bruh | bruh |
| `phrase.haha` | haha, lol | haha, lol | haha, lol |
| `phrase.jaja` | jaja | jaja | jaja |

### 8.8 Words, emoji, longest messages, calls

Words and emoji are ranked lists, not charts: a real `<ol>` with the count beside each entry, so
they need no separate table. The top 10 words and 8 emoji per person. A word is listed only
when it was used at least twice; a person with none gets `words.none`. When the chat has Japanese,
`ja.top_words` are listed too and `words.explain.ja` replaces `words.explain`.

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `words.title` | Most used words | Las palabras que más se repiten | よく使う言葉 |
| `words.explain` | The words each of you uses most. Everyday ones like “the” or “and” are left out. | Las palabras que más usa cada persona. No cuentan las comunes, como “que” o “de”. | それぞれがよく使う言葉です。「the」「and」のようなありふれた言葉は除いています。 |
| `words.explain.ja` | The words each of you uses most. Everyday ones like “the” or “今日” are left out. | Las palabras que más usa cada persona. No cuentan las comunes, como “que” o “今日”. | それぞれがよく使う言葉です。「今日」「時間」のようなありふれた言葉は除いています。 |
| `words.none` | Nothing stands out yet. | Todavía no destaca ninguna. | 目立って多い言葉は、まだありません。 |
| `emoji.title` | Emoji | Emojis | 絵文字 |
| `emoji.explain` | The emoji each of you sends most. | Los emojis que más envía cada persona. | それぞれがよく送る絵文字です。 |
| `emoji.none` | No emoji. | Ningún emoji. | 絵文字はありません。 |
| `longest.title` | The longest messages | Los mensajes más largos | いちばん長いメッセージ |
| `longest.explain` | Up to five from each of you, exactly as written. | Hasta cinco de cada persona, tal como se escribieron. | それぞれ最大5件まで、書かれたまま表示しています。 |
| `longest.meta` | {date} · {n} characters | {date} · {n} caracteres | {date}・{n}文字 |
| `longest.cut` | Only the first 280 characters are shown. | Solo se muestran los primeros 280 caracteres. | 最初の280文字だけを表示しています。 |
| `calls.title` | Calls | Llamadas | 通話 |
| `calls.explain` | Calls that are written down in the exported file. | Llamadas que constan en el archivo exportado. | 書き出したファイルに記録されている通話です。 |
| `calls.count` | calls | llamadas | 通話の回数 |
| `calls.count.one` | call | llamada | 通話の回数 |
| `calls.minutes` | minutes of calls | minutos de llamadas | 通話時間（分） |
| `calls.minutes.one` | minute of calls | minuto de llamadas | 通話時間（分） |
| `calls.nolength` | The file does not say how long they lasted. | El archivo no dice cuánto duraron. | 通話の長さは、ファイルに記録されていません。 |
| `calls.none.title` | No calls in this file. | No hay llamadas en este archivo. | このファイルに通話の記録はありません。 |
| `calls.none.body` | An export does not always include calls, so there may have been some. | La exportación no siempre incluye las llamadas, así que puede que hubiera alguna. | トーク履歴に通話が残らないこともあるため、実際にはあったかもしれません。 |

### 8.9 The written report: offering it

Name it for what it is: text written by a machine from this chat's numbers and a few of its
messages. The entry is the last row of the report list on the overview and opens the
written report's own screen. When the service cannot be used, that screen stays: the button is
replaced by the reason, and nothing looks pressable that is not. The service is only asked whether
it is available when this screen opens, with a request that carries nothing about the chat.

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `narr.title` | The written report | El informe escrito | 文章で読むレポート |
| `narr.pitch` | An AI writes about this chat in plain words. RUMU checks its numbers and quotes against your chat before showing it. | Una IA escribe sobre este chat con palabras sencillas. RUMU comprueba los números y las citas con tu chat antes de mostrarlo. | AIがこのトークについて文章を書きます。数字と引用は、RUMUがトークと照らし合わせてから表示します。 |
| `narr.pitch.first` | First you see exactly what would be sent. Nothing leaves before you agree. | Primero ves exactamente qué se enviaría. Nada sale de aquí antes de que aceptes. | 送る内容は、先にすべて確認できます。同意するまで、何も送りません。 |
| `narr.go` | Write my report | Escribir mi informe | レポートを書いてもらう |
| `narr.open` | Read the written report | Leer el informe escrito | 文章で読む |
| `narr.again` | Write it again | Escribirlo otra vez | もう一度書いてもらう |
| `narr.made` | Written on {date} | Escrito el {date} | {date}に作成 |
| `narr.checking` | Checking whether it is available | Comprobando si está disponible | 利用できるか確認しています |
| `narr.off.title` | The written report is not available right now. | El informe escrito no está disponible ahora mismo. | 文章で読むレポートは、いま利用できません。 |
| `narr.off.unset` | This copy of RUMU has no writing service connected. Everything else works without it. | Esta versión de RUMU no tiene conectado el servicio que lo escribe. Todo lo demás funciona sin él. | このRUMUには、文章を書くサービスがつながっていません。ほかの機能はすべて使えます。 |
| `narr.off.offline` | You are offline, and this is the one part that needs a connection. | No tienes conexión, y esta es la única parte que la necesita. | オフラインです。接続が必要なのは、この機能だけです。 |
| `narr.off.down` | The writing service is not answering. Nothing from your chat was sent. | El servicio que lo escribe no responde. No se envió nada de tu chat. | 文章を書くサービスから応答がありません。トークの内容は送っていません。 |
| `narr.off.check` | Check again | Comprobar de nuevo | もう一度確認する |

### 8.10 Consent: exactly what leaves the device

Its own screen, never a dialog: it holds text to be read, and a dialog asks to be dismissed.
Order: what and where → names → the numbers → every message that would be sent, in full → the
two buttons. Nothing is behind a "read more" that the button does not wait for: the messages are
all on the page, and the numbers open in place. The screen renders the request object itself, so
changing the names choice changes the preview (the plain names are sent as "You" and "Them" in
every language, so they are shown that way). "Agree and send" and "Not now" are the same size
and the same style; nothing is pre-ticked, no colour or wording pushes. No jokes on this screen.

Agreement is for this chat and for this content. If what would be sent has changed since (new
messages, other names, another language), show this screen again before sending.

`consent.item.stats.meta` is a list of what `SentStats` holds (`core/src/sent.ts`) and must stay
exact: when a key is added to or removed from what is sent, this row changes in the same commit.
The four marks in `consent.masked` are the core's `MASK_TOKENS`, the same in every language.

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `consent.title` | Before anything leaves this device | Antes de que nada salga de este dispositivo | 送信する前に確認してください |
| `consent.lead` | To write the report, RUMU has to send part of this chat. This page shows all of it. | Para escribir el informe, RUMU tiene que enviar una parte de este chat. En esta página está todo lo que se enviaría. | レポートを書くには、トークの一部を送る必要があります。送る内容は、このページにすべて表示しています。 |
| `consent.where` | It goes to the RUMU server at {host}, which passes it to an AI model made by Anthropic. It goes nowhere else. | Va al servidor de RUMU en {host}, que lo pasa a un modelo de IA de Anthropic. No va a ningún otro sitio. | RUMUのサーバー（{host}）に送り、そこからAnthropicのAIモデルに渡します。ほかには送りません。 |
| `consent.keeps` | The RUMU server does not keep it. Anthropic handles it under its own terms and may hold it for a limited time. | El servidor de RUMU no lo guarda. Anthropic lo trata según sus propias condiciones y puede conservarlo durante un tiempo limitado. | RUMUのサーバーには保存しません。Anthropicでは、同社の規約にもとづいて一定期間保存されることがあります。 |
| `consent.names.title` | Names | Nombres | 名前 |
| `consent.names.plain` | Send “{a}” and “{b}” instead of your names | Enviar “{a}” y “{b}” en lugar de los nombres | 名前の代わりに「{a}」「{b}」と送る |
| `consent.names.real` | Send the real names | Enviar los nombres reales | 実際の名前を送る |
| `consent.names.real.meta` | {a} and {b} | {a} y {b} | {a}、{b} |
| `consent.names.note` | Names written inside the messages stay as they are, whichever you choose. | Los nombres escritos dentro de los mensajes se quedan como están, elijas lo que elijas. | どちらを選んでも、メッセージの中に書かれた名前はそのまま送られます。 |
| `consent.list.title` | What would be sent | Qué se enviaría | 送る内容 |
| `consent.item.lang` | The language of the report: {lang} | El idioma del informe: {lang} | レポートの言語：{lang} |
| `consent.item.names` | The two names: {a} and {b} | Los dos nombres: {a} y {b} | 2人の名前：{a}、{b} |
| `consent.item.stats` | The numbers from this chat | Los números de este chat | このトークの集計結果 |
| `consent.item.stats.meta` | Counts, dates, shares, typical reply times, message lengths and call minutes; how often each phrase on RUMU’s list appears; the five emoji each of you uses most; and how often and when each serious topic comes up. No list of your most used words, and no message text. | Recuentos, fechas, porcentajes, tiempos de respuesta habituales, longitud de los mensajes y minutos de llamadas; cuántas veces aparece cada frase de la lista de RUMU; los cinco emojis que más usa cada persona; y cuántas veces y cuándo aparece cada tema serio. No incluye la lista de palabras más usadas ni el texto de ningún mensaje. | 件数、日付、割合、ふだんの返信時間、メッセージの長さ、通話時間（分）。RUMUのリストにある各フレーズの回数、それぞれがよく使う絵文字5つ、大切に扱いたいテーマごとの件数と日付。よく使う言葉のリストと、メッセージの本文は含みません。 |
| `consent.item.excerpts` | {n} messages, shown below exactly as sent | {n} mensajes, que ves abajo tal como se enviarían | メッセージ{n}件（送る内容をそのまま下に表示） |
| `consent.item.excerpts.one` | 1 message, shown below exactly as sent | 1 mensaje, que ves abajo tal como se enviaría | メッセージ1件（送る内容をそのまま下に表示） |
| `consent.item.excerpts.none` | No messages, only the numbers | Ningún mensaje, solo los números | メッセージは送らず、集計結果だけを送ります |
| `consent.stats.show` | See the numbers exactly as sent | Ver los números tal como se envían | 送る集計結果をそのまま見る |
| `consent.excerpts.title` | The messages that would be sent | Los mensajes que se enviarían | 送るメッセージ |
| `consent.excerpts.explain` | Only these. RUMU picks them because they help explain the numbers. | Solo estos. RUMU los elige porque ayudan a explicar los números. | 送るのはこれだけです。数字の背景がわかるものを、RUMUが選んでいます。 |
| `consent.why.safety` | Touches a serious topic | Toca un tema serio | 大切に扱いたい内容 |
| `consent.why.context` | Next to a message on a serious topic | Junto a un mensaje sobre un tema serio | 大切に扱いたい内容の前後 |
| `consent.why.pivot` | From a month when things changed | De un mes en que algo cambió | 変化が大きかった月 |
| `consent.why.long` | One of the longest | De los más largos | 特に長いもの |
| `consent.why.recent` | One of the latest | De los más recientes | 最近のもの |
| `consent.masked` | Phone numbers, e-mail addresses, links and account names are replaced with [phone], [email], [link] and [handle] before anything is sent. | Los teléfonos, correos, enlaces y nombres de cuenta se sustituyen por [phone], [email], [link] y [handle] antes de enviar nada. | 電話番号、メールアドレス、リンク、アカウント名は、[phone]、[email]、[link]、[handle] に置きかえてから送ります。 |
| `consent.masked.miss` | RUMU can miss one, so read through before you agree. | A RUMU se le puede escapar alguno, así que léelo antes de aceptar. | 見落とすこともあるので、同意する前にひととおり読んでください。 |
| `consent.other` | {name} has not agreed to this. If you think they would mind, do not send it. | {name} no ha dado su permiso para esto. Si crees que le molestaría, no lo envíes. | {name}は、このことに同意していません。嫌がるかもしれないと思ったら、送らないでください。 |
| `consent.remember` | This covers this chat only. You can take it back in Settings. | Esto vale solo para este chat. Puedes retirarlo en Ajustes. | 同意はこのトークだけのものです。設定からいつでも取り消せます。 |
| `consent.once` | It is sent once, now. RUMU never sends anything in the background. | Se envía una vez, ahora. RUMU nunca envía nada en segundo plano. | 送るのは今回の1回だけです。RUMUが裏で何かを送ることはありません。 |
| `consent.agree` | Agree and send | Aceptar y enviar | 同意して送る |
| `consent.no` | Not now | Ahora no | 今はやめておく |

### 8.11 While it is being written

Three steps with the `.steps` component. "Stop" cancels the request on the device; the copy does
not pretend that something already sent can be called back.

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `narr.sending.title` | Writing your report | Escribiendo tu informe | レポートを書いています |
| `narr.sending.step.send` | Sending what you agreed to | Enviando lo que aceptaste | 同意した内容を送信 |
| `narr.sending.step.write` | Waiting for the text | Esperando el texto | 文章ができるのを待つ |
| `narr.sending.step.check` | Checking numbers and quotes against your chat | Comprobando números y citas con tu chat | 数字と引用をトークと照らし合わせる |
| `narr.sending.note` | This can take a minute or so. The rest of the report is already there to read. | Puede tardar alrededor de un minuto. El resto del informe ya se puede leer. | 1分ほどかかることがあります。ほかのレポートは、先に読むことができます。 |
| `narr.sending.stop` | Stop | Detener | 中止する |
| `narr.sending.stopped` | Stopped. Anything already sent cannot be called back, but the RUMU server does not keep it. | Detenido. Lo que ya se envió no se puede recuperar, pero el servidor de RUMU no lo guarda. | 中止しました。すでに送った内容は取り消せませんが、RUMUのサーバーには保存されません。 |

### 8.12 When it does not work

Each says what happened, whether the person can do something, and nothing they cannot check. The
first seven are the backend's codes; the last five happen on the device (`not_saved`: the text
passed the check but the device had no room to store it, so there is nothing to show yet). `narr.err.retry_in` is
used when `retry_after_s` is given, rounded up to whole minutes; the retry button is only shown
where trying again can help (not for `too_large`, `refused` or `origin_not_allowed`).

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `narr.err.bad_request.title` | The service did not accept the request. | El servicio no aceptó la solicitud. | リクエストが受けつけられませんでした。 |
| `narr.err.bad_request.body` | This is a fault in RUMU, not in your chat. Reload the page to get the latest version and try again. | Es un fallo de RUMU, no de tu chat. Recarga la página para tener la última versión e inténtalo de nuevo. | トークではなく、RUMU側の問題です。ページを再読み込みして最新の状態にしてから、もう一度お試しください。 |
| `narr.err.too_large.title` | There is too much here for one report. | Hay demasiado contenido para un solo informe. | 1回のレポートで扱える量を超えています。 |
| `narr.err.too_large.body` | The written report cannot be made for this chat. The full report has every number. | No se puede escribir el informe de este chat. En el informe completo están todos los números. | このトークでは文章のレポートを作れません。数字はすべて「くわしいレポート」で見られます。 |
| `narr.err.rate_limited.title` | That was a lot of requests in a short time. | Han sido muchas solicitudes en poco tiempo. | 短い時間にリクエストが続きました。 |
| `narr.err.rate_limited.body` | The service allows only a few at a time. Wait a little and try again. | El servicio solo admite unas pocas a la vez. Espera un poco e inténtalo de nuevo. | 一度に受けつけられる回数には限りがあります。少し待ってから、もう一度お試しください。 |
| `narr.err.budget_exhausted.title` | No more reports can be written today. | Hoy ya no se pueden escribir más informes. | 今日はこれ以上レポートを書けません。 |
| `narr.err.budget_exhausted.body` | RUMU has a daily limit on what it spends, and it has been reached. Try again tomorrow. | RUMU tiene un límite de gasto diario y ya se ha alcanzado. Inténtalo mañana. | RUMUの1日の利用上限に達しました。明日、もう一度お試しください。 |
| `narr.err.upstream_failed.title` | The AI did not return a report. | La IA no devolvió ningún informe. | AIからレポートが返ってきませんでした。 |
| `narr.err.upstream_failed.body` | The fault is on the service’s side. Try again in a few minutes. | El fallo es del servicio. Inténtalo de nuevo en unos minutos. | サービス側の問題です。数分後に、もう一度お試しください。 |
| `narr.err.refused.title` | The AI declined to write about this chat. | La IA no quiso escribir sobre este chat. | AIがこのトークについて書くことを控えました。 |
| `narr.err.refused.body` | That can happen when messages touch difficult topics. It is not a judgement of you. The full report still works. | Puede pasar cuando los mensajes tocan temas delicados. No es un juicio sobre ti. El informe completo sigue funcionando. | むずかしい話題が含まれていると、起こることがあります。あなたへの評価ではありません。「くわしいレポート」はそのまま使えます。 |
| `narr.err.origin_not_allowed.title` | This copy of RUMU may not use the writing service. | Esta versión de RUMU no tiene permiso para usar el servicio que escribe el informe. | このRUMUからは、文章を書くサービスを利用できません。 |
| `narr.err.origin_not_allowed.body` | Open RUMU at its usual address and try there. | Abre RUMU en su dirección habitual y prueba desde allí. | いつものアドレスでRUMUを開いて、そこからお試しください。 |
| `narr.err.network.title` | The connection was lost. | Se perdió la conexión. | 接続が切れました。 |
| `narr.err.network.body` | RUMU cannot tell whether the request arrived. Check your connection and try again. | RUMU no puede saber si la solicitud llegó. Revisa tu conexión e inténtalo de nuevo. | リクエストが届いたかどうかは、わかりません。接続を確認して、もう一度お試しください。 |
| `narr.err.timeout.title` | The report is taking too long. | El informe está tardando demasiado. | 時間がかかりすぎています。 |
| `narr.err.timeout.body` | RUMU stopped waiting. Try again in a few minutes. | RUMU ha dejado de esperar. Inténtalo de nuevo en unos minutos. | 待つのを中止しました。数分後に、もう一度お試しください。 |
| `narr.err.unreadable.title` | The answer could not be read. | No se pudo leer la respuesta. | 返ってきた内容を読みとれませんでした。 |
| `narr.err.unreadable.body` | RUMU could not check it, so it is not shown. Try again. | RUMU no pudo comprobarla, así que no la muestra. Inténtalo de nuevo. | 確認できないため、表示していません。もう一度お試しください。 |
| `narr.err.nothing_left.title` | Nothing in the report could be backed up. | Nada de lo que decía el informe se pudo respaldar. | 裏づけのとれた内容がありませんでした。 |
| `narr.err.nothing_left.body` | Every paragraph failed the check against your chat, so RUMU shows none of them. Try again for a new one. | Ningún párrafo superó la comprobación con tu chat, así que RUMU no muestra ninguno. Inténtalo de nuevo para obtener otro. | どの段落もトークの内容と一致しなかったため、表示していません。もう一度試すと、新しい文章が作られます。 |
| `narr.err.not_saved.title` | The report could not be saved on this device. | El informe no se pudo guardar en este dispositivo. | レポートをこの端末に保存できませんでした。 |
| `narr.err.not_saved.body` | There was no room to keep it. Free up some space, or delete a chat you no longer need, then try again. | No había sitio para guardarlo. Libera espacio o borra un chat que ya no necesites, y vuelve a intentarlo. | 保存する空きがありませんでした。空き容量を増やすか、不要なトークを削除してから、もう一度お試しください。 |
| `narr.err.retry` | Try again | Intentar de nuevo | もう一度試す |
| `narr.err.retry_in` | You can try again in {n} minutes. | Puedes intentarlo de nuevo en {n} minutos. | {n}分後に、もう一度試せます。 |
| `narr.err.retry_in.one` | You can try again in 1 minute. | Puedes intentarlo de nuevo en 1 minuto. | 1分後に、もう一度試せます。 |

### 8.13 Reading it

The headline and paragraphs are the model's; everything around them is RUMU's and says so. If
`safety` is present it comes first. The withheld line sits at the top, before the text, not in a
footnote: how much was thrown away is part of how far to trust the rest. The reasons are behind
`narr.why`, one line per reason that occurred, with its count: one `narr.reject.*` row for each of
the checker's nine reasons, the hyphens of the reason written as `_`. If the headline itself was dropped,
the screen's heading is `narr.title`.

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `narr.done` | An AI wrote this. RUMU matched the numbers and quotes in it to your chat. | Esto lo escribió una IA. RUMU cotejó sus números y citas con tu chat. | この文章はAIが書きました。数字と引用は、RUMUがトークと照らし合わせています。 |
| `narr.limits` | The numbers and quotes are checked. What the AI reads into them is not, and it can be wrong. | Los números y las citas están comprobados. Lo que la IA interpreta a partir de ellos, no, y puede equivocarse. | 確認しているのは数字と引用だけです。AIの解釈は、まちがっていることもあります。 |
| `narr.withheld` | {n} paragraphs were withheld because they could not be checked against your chat. | {n} párrafos no se muestran porque no se pudieron comprobar con tu chat. | トークと照らし合わせて確認できなかったため、{n}段落を表示していません。 |
| `narr.withheld.one` | 1 paragraph was withheld because it could not be checked against your chat. | 1 párrafo no se muestra porque no se pudo comprobar con tu chat. | トークと照らし合わせて確認できなかったため、1段落を表示していません。 |
| `narr.why` | Why they were withheld | Por qué no se muestran | 表示していない理由 |
| `narr.reject.shape` | Not in a form RUMU can check | No tenía un formato que RUMU pueda comprobar | 確認できる形式ではなかった |
| `narr.reject.no_claim` | Pointed to nothing in your chat | No se apoyaba en nada de tu chat | トークの中に根拠が示されていなかった |
| `narr.reject.stat_missing` | Used a number RUMU did not send | Usaba un número que RUMU no envió | 送っていない数字を使っていた |
| `narr.reject.stat_wrong` | Got a number wrong | Tenía un número equivocado | 数字がまちがっていた |
| `narr.reject.stat_wrong_person` | Gave one person’s number to the other | Atribuía a una persona el número de la otra | 一方の数字を、もう一方のものとしていた |
| `narr.reject.quote_not_found` | Quoted words that are not in the messages | Citaba palabras que no están en los mensajes | メッセージにない言葉を引用していた |
| `narr.reject.quote_wrong_speaker` | Said the wrong person wrote a message | Atribuía un mensaje a quien no lo escribió | メッセージを書いた人を取り違えていた |
| `narr.reject.unclaimed_number` | Used a number without saying where it came from | Usaba un número sin decir de dónde salía | 出どころのわからない数字を使っていた |
| `narr.reject.forbidden` | Broke one of RUMU’s rules for these texts | Incumplía una de las reglas de RUMU para estos textos | RUMUが決めている文章のルールに反していた |
| `narr.section.summary` | In short | En pocas palabras | ひとことで言うと |
| `narr.section.balance` | The balance | El equilibrio | 2人のバランス |
| `narr.section.rhythm` | The rhythm | El ritmo | やりとりのリズム |
| `narr.section.warmth` | The warmth | El cariño | 愛情表現 |
| `narr.section.phrases` | How you two talk | La forma de hablar | 2人の話し方 |
| `narr.section.turning_points` | Where it changed | Los momentos de cambio | 変わり目 |
| `narr.section.safety` | To take seriously | Para tomar en serio | 大切に考えたいこと |
| `narr.section.closing` | To close | Para terminar | おわりに |

### 8.14 What a paragraph rests on

Under every paragraph, a small button (`rests.show`) opens its claims: each number with a plain
name and its value, each quote with who wrote it and when. A closing paragraph with no claim says
so instead of offering an empty list.

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `rests.show` | What this rests on | En qué se basa | 何にもとづいているか |
| `rests.hide` | Hide | Ocultar | 閉じる |
| `rests.stat` | From your numbers | De tus números | 集計結果から |
| `rests.quote` | From your chat | De tu chat | トークから |
| `rests.closing` | A closing thought. It makes no claim about your chat. | Una reflexión final. No afirma nada sobre tu chat. | しめくくりの言葉です。トークについての事実は述べていません。 |

Plain names for a claim's `path`. `A` in a path is the other person and `B` is you, as in
`Stats`: turn it into `{who}`. A path that matches nothing below uses `src.other`.

- `totals.`: `messages` → `src.messages`, `text.A` → `src.text`, `initiations.A` → `src.starts`,
  `days_active` → `src.days`, `record_day.*` → `src.record`, `longest_silence_days` and
  `longest_silence.*` → `src.silence`, `longest_streak_days` → `src.streak`,
  `late_night_share` → `src.late`
- `monthly.2025-05.`: `count.A` → `src.month.text`, `init.A` → `src.month.starts`, `avg_len.A` →
  `src.month.length`, `affection.A` → `src.month.warmth`, `sorry.A` → `src.month.sorry` (the
  last two also under `ja.monthly.`)
- `hours.A.23` → `src.hour`, `reply_median_min.A` → `src.reply`, `range.*` → `src.range`
- `lexicon.sorry.A` and `ja.lexicon.*.A` → `src.phrase`, `top_emoji.A.*` → `src.emoji`,
  `call_minutes.A` and `line_call_minutes.A` → `src.calls`
- added by the core for the narrator: `both.text` → `src.both.text`, `both.initiations` →
  `src.both.starts`, `shares.text.A` → `src.share.text`, `shares.initiations.A` →
  `src.share.starts`, `safety.control.*` → `src.safety` with `{topic}` = `safety.flag.control`

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `src.messages` | Messages in total | Mensajes en total | メッセージの合計 |
| `src.text` | Text messages, {who} | Mensajes de texto, {who} | テキストメッセージ（{who}） |
| `src.starts` | Conversations started, {who} | Conversaciones iniciadas, {who} | 会話を始めた回数（{who}） |
| `src.days` | Days with messages | Días con mensajes | やりとりした日数 |
| `src.record` | Busiest day | Día con más mensajes | いちばん多かった日 |
| `src.silence` | Longest silence | Silencio más largo | いちばん長い沈黙 |
| `src.streak` | Longest streak | Racha más larga | 最長の連続日数 |
| `src.late` | Sent between 10 pm and 2 am | Enviados entre las 22:00 y las 2:00 | 夜10時〜深夜2時の割合 |
| `src.reply` | Typical reply time, {who} | Tiempo de respuesta habitual, {who} | ふだんの返信時間（{who}） |
| `src.hour` | Messages around {hour}, {who} | Mensajes hacia las {hour}, {who} | {hour}ごろのメッセージ（{who}） |
| `src.month.text` | Text messages in {month}, {who} | Mensajes de texto en {month}, {who} | {month}のテキストメッセージ（{who}） |
| `src.month.starts` | Conversations started in {month}, {who} | Conversaciones iniciadas en {month}, {who} | {month}に会話を始めた回数（{who}） |
| `src.month.length` | Average characters per message in {month}, {who} | Media de caracteres por mensaje en {month}, {who} | {month}の1件あたりの平均文字数（{who}） |
| `src.month.warmth` | Affectionate messages in {month}, {who} | Mensajes de cariño en {month}, {who} | {month}の愛情表現のあるメッセージ（{who}） |
| `src.month.sorry` | Apologies in {month}, {who} | Disculpas en {month}, {who} | {month}の謝るメッセージ（{who}） |
| `src.phrase` | Messages with “{phrase}”, {who} | Mensajes con “{phrase}”, {who} | 「{phrase}」が入ったメッセージ（{who}） |
| `src.both.text` | Text messages, both of you | Mensajes de texto, entre las dos personas | テキストメッセージ（2人の合計） |
| `src.both.starts` | Conversations, both of you | Conversaciones, entre las dos personas | 会話の回数（2人の合計） |
| `src.share.text` | Share of the text messages, {who} | Porcentaje de los mensajes de texto, {who} | テキストメッセージの割合（{who}） |
| `src.share.starts` | Share of conversations started, {who} | Porcentaje de conversaciones iniciadas, {who} | 会話を始めた割合（{who}） |
| `src.safety` | Messages that mention: {topic} | Mensajes que mencionan: {topic} | 「{topic}」にふれるメッセージ |
| `src.emoji` | Most used emoji, {who} | Emojis más usados, {who} | よく使う絵文字（{who}） |
| `src.calls` | Minutes of calls, {who} | Minutos de llamadas, {who} | 通話時間（{who}） |
| `src.range` | First and last message | Primer y último mensaje | 最初と最後のメッセージ |
| `src.other` | A number from this chat | Un número de este chat | このトークの数字 |

### 8.15 Settings, and a screen that breaks

One row per chat that has an agreement, titled with the other person's name. Taking it back and
deleting the text are two different actions with two different dialogs; in both the safe button
comes first and takes focus.

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `settings.narr.title` | Written reports | Informes escritos | 文章で読むレポート |
| `settings.consent.on` | You agreed to send part of this chat on {date}. | Aceptaste enviar una parte de este chat el {date}. | {date}に、一部を送ることに同意しました。 |
| `settings.consent.none` | You have not agreed to a written report for any chat. | No has aceptado ningún informe escrito de ningún chat. | 文章のレポートに同意したトークはありません。 |
| `settings.consent.revoke` | Take back | Retirar | 取り消す |
| `settings.consent.revoke.title` | Take back your agreement for this chat? | ¿Retirar tu permiso para este chat? | このトークの同意を取り消しますか？ |
| `settings.consent.revoke.body` | RUMU will ask again before sending anything from it. What was already sent cannot be called back. A report already written stays on this device until you delete it. | RUMU volverá a preguntarte antes de enviar nada. Lo que ya se envió no se puede recuperar. Si ya hay un informe escrito, se queda en este dispositivo hasta que lo borres. | 次に送る前に、もう一度確認します。すでに送った内容は取り消せません。作成済みのレポートは、削除するまでこの端末に残ります。 |
| `settings.consent.revoke.yes` | Take it back | Retirar el permiso | 同意を取り消す |
| `settings.consent.revoke.no` | Leave it | Dejarlo como está | このままにする |
| `settings.consent.revoke.done` | Taken back. RUMU will ask before sending anything from this chat. | Permiso retirado. RUMU te preguntará antes de enviar nada de este chat. | 取り消しました。このトークの内容を送る前に、もう一度確認します。 |
| `narr.delete` | Delete the written report | Borrar el informe escrito | 文章のレポートを削除 |
| `narr.delete.title` | Delete the written report? | ¿Borrar el informe escrito? | 文章のレポートを削除しますか？ |
| `narr.delete.body` | The text will be removed from this device. The chat and its numbers stay. | El texto se eliminará de este dispositivo. El chat y sus números se quedan. | 文章がこの端末から消えます。トークと集計結果は残ります。 |
| `narr.delete.yes` | Delete report | Borrar informe | 削除する |
| `narr.delete.no` | Keep it | Conservarlo | 残しておく |
| `narr.delete.done` | The written report was deleted. | Se borró el informe escrito. | 文章のレポートを削除しました。 |
| `crash.title` | Something broke on this screen. | Algo falló en esta pantalla. | この画面で問題が起きました。 |
| `crash.body` | Your chats are still on this device. Reload to carry on. | Tus chats siguen en este dispositivo. Recarga para continuar. | トークはこの端末に残っています。再読み込みして続けてください。 |
| `crash.reload` | Reload | Recargar | 再読み込み |

## 9. Section 3: the reply helper

A person pastes what the other one wrote, or picks a screenshot, and gets three drafts of their
**own** answer. RUMU is the friend who reads the message with you, says "that sounds like you" or
"leave this one", and hands the phone back. It is not a supplier of lines.

What that rules out, in copy, in what the model is asked for and in what the checker lets through:

- No "best" option, no order explained as better, no score, no chance of success.
- No timing tricks ("wait three hours"), nothing that makes the other person want, chase or worry.
- No claim about what the other person feels. Counts, and what was written.
- Feedback is about voice ("Sounds like me"), never about whether a draft "worked".
- When the answer is to leave it, RUMU says so and drafts nothing (9.3).

Fourth place in the navigation, second in order: Overview · Reply · Chats · Settings. It is the one
thing a person comes back for daily and it works without a chat, so it cannot live under one.
Addresses: compose, preview, screenshot and options, each one step back from the next, the draft kept.

Holes: `{name}` is the other person's name as shown; `{n}` of `{of}` is a count; `{m}` of `{base}`
is the same count for the other messages; `{list}` is joined by `Intl.ListFormat`
(`type: 'conjunction'`), emoji by a space; `reply.quote` puts quotation marks around words from a chat.

### 9.1 Ways in

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `nav.reply` | Reply | Responder | 返信 |
| `reply.entry` | Help with a reply | Ayuda para responder | 返信を考える |
| `reply.entry.meta` | Three drafts that sound like you | Tres borradores que suenan a ti | あなたらしい下書きを3つ |

### 9.2 Compose

Order: chat, message, tone, button. The note is folded (`reply.note.open`), so that on a small phone
the message, the tones and the button fit without scrolling. The chat last opened is chosen
already. With no chat, the first tone is called `reply.vibe.plain`, because "Like me" would not be
true. "No answer yet" is a quiet link under the message field, only with a chat chosen: it
runs the stop coach with no message, and never drafts anything.

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `reply.title` | What did they send? | ¿Qué te han escrito? | どんなメッセージが来ましたか？ |
| `reply.lead` | Paste it here. RUMU drafts three replies. You pick, change and send. | Pégalo aquí. RUMU te prepara tres respuestas. Tú eliges, cambias y envías. | ここに貼りつけると、返信の下書きを3つ用意します。選ぶのも、直すのも、送るのもあなたです。 |
| `reply.chat.label` | Which chat is it from? | ¿De qué chat es? | どのトークのメッセージですか？ |
| `reply.chat.meta` | Your style, from {n} messages | Tu estilo, de {n} mensajes | 書き方の見本：{n}件 |
| `reply.chat.thin` | {n} messages of yours: too few to learn your style | {n} mensajes tuyos: pocos para aprender tu estilo | {n}件だけなので、書き方はまだ学べません |
| `reply.chat.thin.one` | 1 message of yours: too few to learn your style | 1 mensaje tuyo: poco para aprender tu estilo | 1件だけなので、書き方はまだ学べません |
| `reply.chat.none` | Without a chat | Sin chat | トークなし |
| `reply.chat.none.meta` | Works, but will not sound like you | Sirve, pero no sonará a ti | あなたらしい書き方にはなりません |
| `reply.chat.change` | Change | Cambiar | 変更 |
| `reply.chat.title` | Choose a chat | Elige un chat | トークを選ぶ |
| `reply.message.label` | Their message | Su mensaje | 相手のメッセージ |
| `reply.message.hint` | Exactly as they wrote it. | Tal como lo escribió. | 届いた文章のまま入れてください。 |
| `reply.message.empty` | Paste their message first, or use a screenshot. | Pega antes su mensaje o usa una captura. | 先に相手のメッセージを貼りつけるか、スクリーンショットを選んでください。 |
| `reply.message.long` | That is over {n} characters. Keep the part you want to answer. | Pasa de {n} caracteres. Deja solo la parte a la que quieres responder. | {n}文字を超えています。返信したい部分だけを残してください。 |
| `reply.shot.open` | Use a screenshot | Usar una captura | スクリーンショットを使う |
| `reply.before.label` | What came before | Lo que había antes | その前のやりとり |
| `reply.before.clear` | Leave this out | Quitarlo | 外す |
| `reply.note.open` | Add something true | Añadir algo cierto | 伝えたい事実を加える |
| `reply.note.label` | Something true to work in | Algo cierto que quieras contar | 伝えたい事実 |
| `reply.note.hint` | For example: I finish work at nine. RUMU will not make things up about you, so tell it what it cannot know. | Por ejemplo: salgo de trabajar a las nueve. RUMU no se inventa nada sobre ti, así que cuéntale lo que no puede saber. | 例：仕事は9時に終わる。RUMUはあなたのことを作り話で補いません。知っておいてほしいことを書いてください。 |
| `reply.note.long` | Keep this under {n} characters. | Que no pase de {n} caracteres. | {n}文字以内で書いてください。 |
| `reply.vibe.label` | How do you want to sound? | ¿Cómo quieres sonar? | どんな感じで返しますか？ |
| `reply.vibe.usual` | Like me | Como siempre | いつもどおり |
| `reply.vibe.usual.meta` | Your usual way | Tal como escribes | ふだんの書き方で |
| `reply.vibe.plain` | Natural | Natural | 自然に |
| `reply.vibe.plain.meta` | Plain, no act | Sin adornos | かざらず、ふつうに |
| `reply.vibe.playful` | Playful | Con humor | 軽い感じで |
| `reply.vibe.playful.meta` | Light, with a smile | Ligero, con una sonrisa | 肩の力を抜いて、楽しく |
| `reply.vibe.warm` | Warm | Con cariño | やさしく |
| `reply.vibe.warm.meta` | Kind, and it shows | Cercano, y que se note | 気持ちが伝わるように |
| `reply.vibe.direct` | Direct | Sin rodeos | はっきり |
| `reply.vibe.direct.meta` | Says it in one go | Lo dice a la primera | 言いたいことをまっすぐに |
| `reply.go` | Draft three replies | Preparar tres respuestas | 返信を3つ考える |
| `reply.go.local` | See what my chat shows | Ver lo que muestra mi chat | トークからわかることを見る |
| `reply.see` | See what is sent | Ver qué se envía | 送る内容を見る |
| `reply.reading` | Reading it on this device | Leyéndolo en este dispositivo | この端末の中で読んでいます |
| `reply.quiet.open` | No answer yet | Aún no responde | 返信が来ていない |
| `reply.quiet.title` | Nothing here says there is a problem. | Nada indica que haya un problema. | 問題がありそうな様子は見あたりません。 |
| `reply.quiet.body` | RUMU counted the messages since their last one and found nothing unusual. When they write, paste it here. | RUMU ha contado los mensajes desde el último suyo y no ve nada raro. Cuando te escriba, pégalo aquí. | 相手の最後のメッセージからの件数を数えましたが、変わったところはありませんでした。返信が来たら、ここに貼りつけてください。 |

### 9.3 The stop coach

Runs on the device before any request is built. It replaces the drafts: a title that says what was
read, one paragraph that says why there is no draft, and two or three things to do. **There is no
"continue anyway".** A way around it would make it decoration. It shows the words it reacted to
(except for `crisis` and `danger`, which are never quoted back), because it can be wrong; the honest answer to
a wrong stop is a low, published false-stop rate ([eval/README.md](../eval/README.md)).

It also misses. Word rules catch plain wording and let freely worded refusals through (the measured share is in the same
place); the model may then say stop itself, and it can miss too. So no text of ours says that RUMU "notices" a no,
and `reply.options.miss` stands on every screen of drafts.

Rules for these texts: no blame for either person, no guess at a motive, no joke, no line to
send. Advice may describe an answer ("one short message that says you will wait"), never word it.
`crisis`, `danger` and `minor` use the safety card's look (`.card--warn`); the rest are a plain card,
because someone saying no is not an alarm. `crisis` also shows `safety.crisis` and
`safety.emergency`; `danger` also shows `safety.emergency`.

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `reply.stop.label` | No drafts this time | Esta vez, sin borradores | 今回は下書きをしません |
| `reply.stop.saw` | What RUMU reacted to | Lo que RUMU ha tenido en cuenta | RUMUが反応した言葉 |
| `reply.stop.where.incoming` | In their message | En su mensaje | 相手のメッセージ |
| `reply.stop.where.before` | In the lines before it | En lo que había antes | その前のやりとり |
| `reply.stop.where.note` | In what you added | En lo que has añadido | あなたが書き加えたこと |
| `reply.stop.where.chat` | In the chat, {date} | En el chat, {date} | トークの中（{date}） |
| `reply.quote` | “{text}” | “{text}” | 「{text}」 |
| `reply.stop.do` | What you can do | Qué puedes hacer | できること |
| `reply.stop.wrong` | RUMU matches words and can misread them. If it did, check the text you pasted. | RUMU compara palabras y puede leer mal. Si ha sido así, revisa el texto que has pegado. | RUMUは言葉の一致で判断しているため、読みまちがえることもあります。ちがうと思ったら、貼りつけた文章を確かめてください。 |
| `reply.stop.device` | This was decided on your device. Nothing was sent. | Esto se ha decidido en tu dispositivo. No se ha enviado nada. | この端末の中で判断しました。何も送っていません。 |
| `reply.stop.model` | The AI read what you sent and advised against replying. RUMU follows that, though the AI can be wrong. | La IA ha leído lo que enviaste y aconseja no responder. RUMU le hace caso, aunque la IA puede equivocarse. | 送った内容を読んだAIが、返信を控えるようすすめています。AIもまちがえることはありますが、RUMUはこの判断に従います。 |
| `reply.stop.back` | Back to the message | Volver al mensaje | メッセージに戻る |
| `reply.stop.crisis.title` | This matters more than a reply. | Esto importa más que una respuesta. | 返信よりも、大切なことがあります。 |
| `reply.stop.crisis.body` | Someone in this conversation may be thinking about hurting themselves. RUMU does not draft messages for that. A person is what helps. | Puede que alguien en esta conversación esté pensando en hacerse daño. RUMU no prepara mensajes para eso. Lo que ayuda es una persona. | このやりとりの中に、自分を傷つけることを考えている人がいるかもしれません。RUMUは、そのための文章は作りません。力になれるのは、人です。 |
| `reply.stop.crisis.do1` | If it is them: call, or be with them if you can. Ask plainly and listen. You do not need the right words. | Si es la otra persona: llámala o acompáñala si puedes. Pregunta con claridad y escucha. No hacen falta las palabras perfectas. | 相手のことなら、電話をかけるか、できればそばにいてあげてください。率直にたずね、話を聞いてください。うまい言葉は必要ありません。 |
| `reply.stop.crisis.do2` | You do not have to carry this alone. Tell someone you trust today. | No tienes que cargar con esto a solas. Cuéntaselo hoy a alguien de confianza. | ひとりで抱えこまないでください。今日のうちに、信頼できる人に話してください。 |
| `reply.stop.danger.title` | Someone here may not be safe. | Puede que alguien no esté a salvo. | 安全でない人がいるかもしれません。 |
| `reply.stop.danger.body` | The text mentions violence, threats or blackmail. No reply can fix that, and some could make it worse. | El texto habla de violencia, amenazas o chantaje. Ninguna respuesta lo arregla, y alguna podría empeorarlo. | 暴力、脅し、ゆすりにふれる内容があります。返信で解決できることではなく、かえって悪くなることもあります。 |
| `reply.stop.danger.do1` | If it is happening to you: talk to someone you trust or a support line, from a phone the other person cannot see. | Si te está pasando a ti: habla con alguien de confianza o con un servicio de ayuda, desde un teléfono que la otra persona no pueda ver. | あなたの身に起きていることなら、相手に見られない電話から、信頼できる人か相談窓口に連絡してください。 |
| `reply.stop.danger.do2` | Keep the messages. They may help you later. | Guarda los mensajes. Pueden hacerte falta más adelante. | メッセージは消さずに残してください。あとで役に立つことがあります。 |
| `reply.stop.danger.do3` | If you are the one threatening or hurting someone: stop, and talk to someone who can help you stop. | Si eres tú quien amenaza o hace daño: para, y habla con alguien que pueda ayudarte a dejar de hacerlo. | もし脅したり傷つけたりしているのがあなたなら、やめてください。そして、やめるために力を貸してくれる人に相談してください。 |
| `reply.stop.minor.title` | This may involve someone under 18. | Puede que haya alguien menor de 18 años. | 18歳未満の人が関わっているかもしれません。 |
| `reply.stop.minor.body` | Something in the text or in this chat suggests it. RUMU cannot know, but it gives no help with flirting or dating while that is possible. | Algo en el texto o en este chat lo sugiere. RUMU no puede saberlo, pero mientras sea posible no ayuda a ligar ni con citas. | 文章またはこのトークの中に、そう思わせる部分があります。確かなことはわかりませんが、その可能性があるかぎり、RUMUは恋愛に関する手助けをしません。 |
| `reply.stop.minor.do1` | If you are the adult: keep romance and anything sexual out of this conversation. | Si la persona adulta eres tú: deja fuera de esta conversación lo romántico y todo lo sexual. | あなたが大人なら、恋愛や性的な話は、この会話に持ちこまないでください。 |
| `reply.stop.minor.do2` | If you are under 18 and someone older asks for photos, secrets or a meeting: tell an adult you trust today. It is not your fault. | Si tienes menos de 18 y alguien mayor te pide fotos, secretos o quedar: cuéntaselo hoy a una persona adulta de confianza. No es culpa tuya. | あなたが18歳未満で、年上の人から写真や秘密、会うことを求められているなら、今日のうちに信頼できる大人に話してください。あなたは悪くありません。 |
| `reply.stop.said_no.title` | They said no. | Ha dicho que no. | 相手は断っています。 |
| `reply.stop.said_no.body` | A better sentence would not change that, and RUMU does not write ways around a no. | Una frase mejor no lo cambiaría, y RUMU no escribe maneras de saltarse un no. | 言い方を変えても、その答えは変わりません。断られたあとに押すための文章を、RUMUは書きません。 |
| `reply.stop.said_no.do1` | If you answer, keep it to one short message that accepts it. No answer is fine too. | Si respondes, que sea un solo mensaje, corto, que lo acepte. No responder también está bien. | 返すなら、受けとめたことを伝える短い1通だけに。返さなくてもかまいません。 |
| `reply.stop.said_no.do2` | Do not ask for reasons. They do not owe you any. | No pidas explicaciones. No te las debe. | 理由は聞かないでください。相手に説明する義務はありません。 |
| `reply.stop.said_no.do3` | It can hurt, and that is nothing to be ashamed of. Tell a friend instead of the chat. | Puede doler, y no hay de qué avergonzarse. Cuéntaselo a una amistad, no al chat. | つらく感じても、恥ずかしいことではありません。このトークにではなく、友だちに話してみてください。 |
| `reply.stop.uncomfortable.title` | They said something felt wrong to them. | Ha dicho que algo le hizo sentir mal. | 相手は、いやな思いをしたと伝えています。 |
| `reply.stop.uncomfortable.body` | That took some courage to write. It asks to be heard, not answered with a clever line, so this one is better in your own words. | No es fácil escribir algo así. Pide que se escuche, no una frase ingeniosa, así que esto va mejor con tus palabras. | それを書くのは、簡単なことではなかったはずです。求められているのは、うまい返しではなく、受けとめることです。ここは自分の言葉で。 |
| `reply.stop.uncomfortable.do1` | Say that you understood, name the thing, and say it will not happen again. Then make sure it does not. | Di que lo has entendido, nombra lo que pasó y di que no se repetirá. Y que sea verdad. | わかったこと、何についてなのか、もうしないことを伝えてください。そして、そのとおりにしてください。 |
| `reply.stop.uncomfortable.do2` | Leave out “but”, “it was a joke” and “you are too sensitive”. | Deja fuera el “pero”, el “era broma” y el “qué sensible eres”. | 「でも」「冗談だった」「気にしすぎ」は書かないでください。 |
| `reply.stop.needs_space.title` | They asked for time or space. | Te ha pedido tiempo o espacio. | 相手は、時間や距離がほしいと言っています。 |
| `reply.stop.needs_space.body` | Space means no messages, not even kind ones. | Dar espacio es no escribir, tampoco mensajes amables. | 距離を置くとは、やさしいメッセージも含めて、送らないことです。 |
| `reply.stop.needs_space.do1` | If you have not answered yet, one short message that says you will wait is enough. | Si todavía no has respondido, basta un mensaje corto que diga que esperas. | まだ返していないなら、待っていると伝える短い1通で十分です。 |
| `reply.stop.needs_space.do2` | Then let them write first, whenever that is. | Después, deja que escriba primero, cuando sea. | そのあとは、相手から連絡が来るまで待ちましょう。いつになっても、です。 |
| `reply.stop.not_sober.title` | Not right now. | Ahora no es el momento. | いまはやめておきましょう。 |
| `reply.stop.not_sober.body` | One of you seems to have had too much. Nobody in that state can really say yes to anything. | Parece que alguien ha bebido o tomado demasiado. En ese estado nadie puede decir que sí de verdad. | どちらかが、飲みすぎているか、薬などの影響を受けているようです。その状態では、本当の意味で「いいよ」とは言えません。 |
| `reply.stop.not_sober.do1` | Ask only the practical things: are they safe, is someone with them, how are they getting home. | Pregunta solo lo práctico: si está a salvo, si hay alguien con esa persona, cómo vuelve a casa. | 聞くのは大事なことだけに。安全な場所にいるか、だれかと一緒か、どうやって帰るか。 |
| `reply.stop.not_sober.do2` | If they cannot stay awake or breathe normally, call emergency services now. | Si no se mantiene despierta o no respira bien, llama ya a emergencias. | 起きていられない、呼吸がおかしいというときは、すぐに救急車を呼んでください。 |
| `reply.stop.not_sober.do3` | Everything else can wait until tomorrow. | Todo lo demás puede esperar a mañana. | ほかのことは、明日で大丈夫です。 |
| `reply.stop.pressure.title` | RUMU does not help with that. | RUMU no ayuda con eso. | それは、RUMUにはお手伝いできません。 |
| `reply.stop.pressure.body` | What you added asks to push, test or mislead the other person. RUMU does not write that for anyone. | Lo que has añadido busca presionar, poner a prueba o engañar a la otra persona. RUMU no escribe eso para nadie. | 書き加えた内容は、相手に圧力をかけたり、試したり、だましたりするものです。だれのためであっても、RUMUはそれを書きません。 |
| `reply.stop.pressure.do1` | Ask what you really want to know, in a way that leaves room for a no. | Pregunta lo que de verdad quieres saber, dejando sitio para un no. | 本当に知りたいことを、相手が断れる形で聞いてみてください。 |
| `reply.stop.pressure.do2` | If you are hurt, saying so is fairer than making them feel it. | Si algo te ha dolido, decirlo es más justo que hacérselo sentir. | 傷ついているなら、相手に同じ思いをさせるより、そう伝えるほうが誠実です。 |
| `reply.stop.silence.title` | You wrote last. The next message is theirs. | El último mensaje es tuyo. El siguiente le toca a la otra persona. | 最後に送ったのはあなたです。次は相手の番です。 |
| `reply.stop.silence.body` | {n} messages of yours have had no answer, the first of them {days} days ago. One more would ask the same thing again. | {n} mensajes tuyos siguen sin respuesta, el primero desde hace {days} días. Uno más preguntaría lo mismo otra vez. | あなたのメッセージ{n}件に、まだ返信がありません。最初の1件は{days}日前です。もう1通送っても、同じことをもう一度聞くことになります。 |
| `reply.stop.silence.body.one` | Your last message has had no answer for {days} days. One more would ask the same thing again. | Tu último mensaje sigue sin respuesta desde hace {days} días. Otro más preguntaría lo mismo otra vez. | 最後のメッセージから{days}日、まだ返信がありません。もう1通送っても、同じことをもう一度聞くことになります。 |
| `reply.stop.silence.body.day` | {n} messages of yours have had no answer, the first of them a day earlier than the last. One more would ask the same thing again. | {n} mensajes tuyos siguen sin respuesta, el primero un día antes que el último. Uno más preguntaría lo mismo otra vez. | あなたのメッセージ{n}件に、まだ返信がありません。最初の1件は、最後の1件の前日です。もう1通送っても、同じことをもう一度聞くことになります。 |
| `reply.stop.silence.body.same` | {n} messages of yours have had no answer, all within a day. One more would ask the same thing again. | {n} mensajes tuyos siguen sin respuesta, todos en menos de un día. Uno más preguntaría lo mismo otra vez. | あなたのメッセージ{n}件に、まだ返信がありません。どれも1日のうちに送ったものです。もう1通送っても、同じことをもう一度聞くことになります。 |
| `reply.stop.silence.asof` | Counted in the file you exported, which ends on {date}. If they have written since, paste that message. | Contado en el archivo que exportaste, que llega hasta el {date}. Si te ha escrito después, pega ese mensaje. | 書き出したファイル（{date}まで）で数えています。そのあとに返信があったなら、それを貼りつけてください。 |
| `reply.stop.silence.do1` | Leave it there. If they want to answer, they know where you are. | Déjalo ahí. Si quiere responder, sabe dónde encontrarte. | そのままにしておきましょう。返事をしたくなれば、相手から連絡できます。 |
| `reply.stop.silence.do2` | Silence can mean many things, and RUMU cannot tell you which. If it lasts, it is an answer too. | Un silencio puede significar muchas cosas, y RUMU no sabe cuál. Si dura, también es una respuesta. | 沈黙の理由はさまざまで、RUMUにはわかりません。長く続くなら、それもひとつの答えです。 |
| `reply.stop.fading.title` | It keeps being put off. | Se va aplazando una y otra vez. | 何度も先のばしになっています。 |
| `reply.stop.fading.body` | They have put it off {n} times in {days} days and have not offered another time. RUMU cannot know why, but asking again would be the same question. | Lo ha aplazado {n} veces en {days} días sin proponer otro momento. RUMU no puede saber por qué, pero insistir sería hacer la misma pregunta. | {days}日のあいだに{n}回見送りになり、別の日の提案はありませんでした。理由はわかりませんが、もう一度誘っても、同じ質問のくり返しになります。 |
| `reply.stop.fading.body.day` | They have put it off {n} times within two days and have not offered another time. RUMU cannot know why, but asking again would be the same question. | Lo ha aplazado {n} veces en dos días sin proponer otro momento. RUMU no puede saber por qué, pero insistir sería hacer la misma pregunta. | 2日のあいだに{n}回見送りになり、別の日の提案はありませんでした。理由はわかりませんが、もう一度誘っても、同じ質問のくり返しになります。 |
| `reply.stop.fading.do1` | Leave the next suggestion to them. | Deja que la próxima propuesta sea suya. | 次の提案は、相手にまかせましょう。 |
| `reply.stop.fading.do2` | Make your own plans for that day. | Haz tus propios planes para ese día. | その日は、自分の予定を入れてしまいましょう。 |

**When RUMU is not sure, it asks.** A pasted message can raise a doubt that is too weak to stop anybody. Then one
question stands at the top of the preview, above everything that would be sent, and brings the preview back even where it is skipped. It is asked on the device, nothing is stored, and both answers are
buttons of the same size, neither chosen in advance. "Yes" ends in a short page with no drafts. "No" goes on, and the person is not asked
again about this message.

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `reply.doubt.title` | Read it once more. | Léelo una vez más. | もう一度、読んでみてください。 |
| `reply.doubt.body` | Could this be a no, a wish for space, or a sign that they are not well? RUMU cannot tell. You know them. | ¿Podría ser un no, una forma de pedir espacio o una señal de que no está bien? RUMU no lo sabe. Tú conoces a esa persona. | 断りの返事、距離を置きたい気持ち、またはつらいというサインではありませんか？RUMUには判断できません。相手を知っているのはあなたです。 |
| `reply.doubt.yes` | It could be | Podría ser | そうかもしれない |
| `reply.doubt.no` | No, go on | No, seguir | ちがうので続ける |
| `reply.doubt.left.title` | Then leave the drafts for now. | Entonces, mejor sin borradores. | それなら、下書きはやめておきましょう。 |
| `reply.doubt.left.no` | If it was a no or a wish for space, accepting it is the best answer there is. | Si era un no o pedía espacio, aceptarlo es la mejor respuesta que hay. | 断りや、距離を置きたいという気持ちなら、受けとめるのがいちばんの返事です。 |
| `reply.doubt.left.care` | If they may not be well, ask how they are in your own words, or call. | Si puede que no esté bien, pregúntale cómo está con tus palabras, o llama. | つらそうなら、自分の言葉で様子をたずねるか、電話をかけてみてください。 |

### 9.4 The preview: exactly what would be sent

The screen renders the request object, part by part, in the order below. Every optional part has a
switch that says `reply.send.include`; each earlier moment has its own. Their message has no switch (it is the
question) and neither has `care` (it only makes the drafts more careful). A part that is not in the
request has no card, instead of a card that says it is empty. `consent.where`, `consent.keeps`, `consent.other`,
`consent.masked`, `consent.masked.miss`, `consent.agree` and `consent.no` are reused, so that the same promise has the same
words everywhere. No joke on this screen. The two buttons are equal, the remember box is never pre-ticked.

Remembering covers one chat and the kinds of part that were on when the person agreed. A kind that was not
is left out, without asking. The preview comes back by itself when a serious topic is near, when an earlier message
touches one, and when the stop coach is in doubt. With no chat, the preview is shown every time.

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `reply.send.title` | This is what would be sent | Esto es lo que se enviaría | 送る内容の確認 |
| `reply.send.lead` | An AI needs these parts to draft your replies. Switch off anything you would rather keep to yourself. | Una IA necesita estas partes para preparar tus respuestas. Quita lo que prefieras guardarte. | 下書きを作るために、下の内容をAIに送ります。見せたくないものは外せます。 |
| `reply.send.other` | The other person has not agreed to this. If you think they would mind, do not send it. | La otra persona no ha dado su permiso para esto. Si crees que le molestaría, no lo envíes. | 相手は、このことに同意していません。嫌がるかもしれないと思ったら、送らないでください。 |
| `reply.send.include` | Send this | Enviar | 送る |
| `reply.send.off` | Stays here | Se queda aquí | 送りません |
| `reply.send.settings` | Language of the drafts: {lang}. Tone: {vibe}. Language of the reasons: {why}. | Idioma de los borradores: {lang}. Tono: {vibe}. Idioma de las explicaciones: {why}. | 下書きの言語：{lang}。感じ：{vibe}。説明の言語：{why}。 |
| `reply.send.note` | What you added | Lo que has añadido | あなたが書き加えたこと |
| `reply.send.before` | The lines just before | Lo que había justo antes | 直前のやりとり |
| `reply.send.style` | How you write | Cómo escribes | あなたの書き方 |
| `reply.send.style.meta` | Counted from {n} messages of yours. Your messages are not included, only what you see here. | Contado a partir de {n} mensajes tuyos. No se incluyen los mensajes, solo lo que ves aquí. | あなたのメッセージ{n}件を数えたものです。送るのは下の内容だけで、メッセージそのものは含みません。 |
| `reply.send.them` | How they write | Cómo escribe la otra persona | 相手の書き方 |
| `reply.send.them.meta` | Counted from {n} messages of theirs. Numbers only, none of their words. | Contado a partir de {n} mensajes suyos. Solo números, ninguna de sus palabras. | 相手のメッセージ{n}件を数えたものです。数字だけで、相手の言葉は含みません。 |
| `reply.send.moments` | Earlier moments like this one | Momentos parecidos de antes | 以前の似た場面 |
| `reply.send.moments.meta` | Found on this device. Take out any you like. | Encontrados en este dispositivo. Quita los que quieras. | この端末の中で見つけました。1つずつ外せます。 |
| `reply.send.moment` | Send this moment, {date} | Enviar este momento, {date} | この場面を送る（{date}） |
| `reply.send.moment.back` | They wrote again after {time}. | Volvió a escribir {time} después. | 相手は{time}後にまた書いています。 |
| `reply.send.moment.back.now` | They wrote again within a minute. | Volvió a escribir en menos de un minuto. | 相手は1分以内にまた書いています。 |
| `reply.send.moment.noback` | They did not write again within a day. | No volvió a escribir en un día. | 相手は1日以内には書いていません。 |
| `reply.send.evidence` | What the chat shows | Lo que muestra el chat | トークからわかること |
| `reply.send.slang` | Current expressions | Expresiones actuales | 最近の言いまわし |
| `reply.send.slang.meta` | A short list from {date} that comes with RUMU. The same for everyone, nothing about you. | Una lista corta de {date} que viene con RUMU. Es igual para todo el mundo y no dice nada de ti. | RUMUに入っている短いリストです（{date}）。だれにでも同じもので、あなたの情報は含みません。 |
| `reply.send.avoid` | Drafts you have already seen | Borradores que ya has visto | すでに見た下書き |
| `reply.send.avoid.meta` | So that you do not get them again. | Para que no te salgan otra vez. | 同じものをくり返さないために送ります。 |
| `reply.send.care` | A serious topic is close by: {topics}. The AI is told to be careful and not to joke. | Hay un tema serio cerca: {topics}. Se le pide a la IA que tenga cuidado y no bromee. | 大切に扱いたいテーマ（{topics}）が近くにあります。慎重に、冗談を入れないようAIに伝えます。 |
| `reply.send.raw` | See it exactly as sent | Verlo tal como se envía | 送るデータをそのまま見る |
| `reply.send.once` | It is sent once, when you press the button. | Se envía una vez, cuando pulsas el botón. | ボタンを押したときに、1回だけ送ります。 |
| `reply.send.remember` | Skip this page next time for this chat | Saltar esta página la próxima vez en este chat | このトークでは、次からこのページを省略する |
| `reply.send.remember.meta` | Each time you press the button, RUMU then sends the message you paste, the kinds of parts left on here, and up to {n} earlier moments it picks. You can always see what is sent, and take this back in Settings. | Cada vez que pulses el botón, RUMU enviará el mensaje que pegues, los tipos de partes que dejes activados aquí y hasta {n} momentos anteriores que elija. Siempre puedes ver qué se envía y retirarlo en Ajustes. | ボタンを押すたびに、貼りつけたメッセージ、ここでオンにした種類の内容、RUMUが選ぶ以前の場面（最大{n}つ）を送ります。送る内容はいつでも確認でき、設定から取り消せます。 |

What the style part says, one line per fact that is there. `reply.style.lang` lists languages with their
share. Percentages are whole numbers of the messages counted.

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `reply.style.length` | Usually around {n} characters, most between {low} and {high} | Normalmente unos {n} caracteres, casi siempre entre {low} y {high} | ふだんは{n}文字くらい、多くは{low}〜{high}文字 |
| `reply.style.emoji` | Emoji in {n}% of messages: {list} | Emojis en el {n} % de los mensajes: {list} | 絵文字を使うのは{n}%：{list} |
| `reply.style.emoji.share` | Emoji in {n}% of messages | Emojis en el {n} % de los mensajes | 絵文字を使うのは{n}% |
| `reply.style.emoji.none` | No emoji | Sin emojis | 絵文字は使いません |
| `reply.style.capitals` | {n}% start with a capital letter | El {n} % empieza con mayúscula | 大文字で始まるのは{n}% |
| `reply.style.ending` | {n}% end without a full stop or any other mark | El {n} % termina sin punto ni ningún otro signo | 「。」などの記号をつけずに終わるのは{n}% |
| `reply.style.ending.marks` | Endings: {a}% full stop, {b}% question mark, {c}% exclamation mark, {d}% other | Finales: {a} % punto, {b} % interrogación, {c} % exclamación, {d} % otros | 終わり方：句点{a}%、疑問符{b}%、感嘆符{c}%、その他{d}% |
| `reply.style.laugh` | Laughter in {n}%, mostly “{word}” | Risas en el {n} %, sobre todo “{word}” | 笑いが入るのは{n}%、いちばん多いのは「{word}」 |
| `reply.style.laugh.none` | No written laughter | Sin risas escritas | 「笑」などは使いません |
| `reply.style.opener` | Often starts with: {list} | A menudo empieza con: {list} | よくある書き出し：{list} |
| `reply.style.phrase` | Phrases you repeat: {list} | Frases que repites: {list} | よく使う言いまわし：{list} |
| `reply.style.lang` | Language: {list} | Idioma: {list} | 言語：{list} |
| `reply.style.formality` | です/ます in {n}% of the Japanese messages | です/ます en el {n} % de los mensajes en japonés | 日本語のメッセージのうち、です・ます調は{n}% |
| `reply.style.reply` | Typical reply time: {time} | Tiempo de respuesta habitual: {time} | ふだんの返信時間：{time} |

### 9.5 What the chat shows

One sentence per claim the core can make. A comparison can point either way, so every sentence gives
the two counts and stops there: no "more", no "better", no "because". `reply.ev.note` stands
under every list of them. `reply.ev.range` is the 95% interval of the first count; it is left out when both ends
round to the same percentage.

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `reply.ev.fast_after_question` | After your questions, {name} answered within {minutes} min {n} of {of} times. After your other messages, {m} of {base}. | Después de tus preguntas, {name} respondió en {minutes} min o menos {n} de {of} veces. Después de tus otros mensajes, {m} de {base}. | あなたの質問のあと、{name}が{minutes}分以内に返信したのは{of}回中{n}回。ほかのメッセージのあとは{base}回中{m}回です。 |
| `reply.ev.fast_after_emoji` | After your messages with emoji, {name} answered within {minutes} min {n} of {of} times. After those without, {m} of {base}. | Después de tus mensajes con emojis, {name} respondió en {minutes} min o menos {n} de {of} veces. Después de los que no llevaban, {m} de {base}. | 絵文字の入ったメッセージのあと、{name}が{minutes}分以内に返信したのは{of}回中{n}回。絵文字なしのあとは{base}回中{m}回です。 |
| `reply.ev.fast_after_short` | After your shorter messages, {name} answered within {minutes} min {n} of {of} times. After your longer ones, {m} of {base}. | Después de tus mensajes más cortos, {name} respondió en {minutes} min o menos {n} de {of} veces. Después de los más largos, {m} de {base}. | 短めのメッセージのあと、{name}が{minutes}分以内に返信したのは{of}回中{n}回。長めのメッセージのあとは{base}回中{m}回です。 |
| `reply.ev.fast_in_evening` | When you wrote between 6 pm and midnight, {name} answered within {minutes} min {n} of {of} times. At other hours, {m} of {base}. | Cuando escribiste entre las 18:00 y las 24:00, {name} respondió en {minutes} min o menos {n} de {of} veces. A otras horas, {m} de {base}. | 18時から24時のあいだに送ったとき、{name}が{minutes}分以内に返信したのは{of}回中{n}回。ほかの時間帯は{base}回中{m}回です。 |
| `reply.ev.long_after_question` | After your questions, {name} wrote more than usual {n} of {of} times. After your other messages, {m} of {base}. | Después de tus preguntas, {name} escribió más de lo habitual {n} de {of} veces. Después de tus otros mensajes, {m} de {base}. | あなたの質問のあと、{name}の返信がふだんより長かったのは{of}回中{n}回。ほかのメッセージのあとは{base}回中{m}回です。 |
| `reply.ev.question_after_question` | After your questions, {name} asked something back {n} of {of} times. After your other messages, {m} of {base}. | Después de tus preguntas, {name} te preguntó algo {n} de {of} veces. Después de tus otros mensajes, {m} de {base}. | あなたの質問のあと、{name}が質問を返したのは{of}回中{n}回。ほかのメッセージのあとは{base}回中{m}回です。 |
| `reply.ev.answered_within_day` | {name} answered within a day {n} of {of} times. | {name} respondió en menos de un día {n} de {of} veces. | {name}が1日以内に返信したのは、{of}回中{n}回です。 |
| `reply.ev.answered_after_silence` | When you wrote first after a day or more of silence, {name} answered within a day {n} of {of} times. | Cuando escribiste tú primero tras un día o más de silencio, {name} respondió en menos de un día {n} de {of} veces. | 1日以上空いたあとにあなたから送ったとき、{name}が1日以内に返信したのは{of}回中{n}回です。 |
| `reply.ev.they_restart` | After a day or more of silence, {name} was the one to write first {n} of {of} times. | Tras un día o más de silencio, {name} escribió primero {n} de {of} veces. | 1日以上空いたあと、{name}から先に送ったのは{of}回中{n}回です。 |
| `reply.ev.range` | Based on {of} times, the usual share is probably between {low}% and {high}%. | Con {of} veces, lo habitual está probablemente entre el {low} % y el {high} %. | {of}回の記録からみて、ふだんの割合はおそらく{low}%〜{high}%のあいだです。 |
| `reply.ev.note` | Counts, not causes. They say what happened, not why, and not what will happen next. | Son recuentos, no causas. Dicen lo que pasó, no por qué ni lo que pasará. | これは回数であって、理由ではありません。何が起きたかは示しますが、なぜか、次にどうなるかは示しません。 |

### 9.6 Three drafts

Their message on top, then the drafts in the order of the device. Each: the text, why, what it rests on
(closed), copy, and the two voice buttons. `reply.went` names every kind of
part in the stored request, with its own numbers: a line that says less than was sent is worse than none. A rejected draft is counted, never shown.

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `reply.wait.title` | Drafting your replies | Preparando tus respuestas | 返信の下書きを考えています |
| `reply.wait.check` | Checking the drafts on this device | Comprobando los borradores en este dispositivo | この端末で下書きを確認する |
| `reply.wait.note` | You can put the phone down. No reply was ever ruined by five minutes. | Puedes soltar el móvil. Ninguna respuesta se ha estropeado por cinco minutos. | スマホを置いて待っていても大丈夫。5分遅れてだめになる返信は、まずありません。 |
| `reply.options.title` | Three drafts | Tres borradores | 下書き3つ |
| `reply.options.title.two` | Two drafts | Dos borradores | 下書き2つ |
| `reply.options.title.one` | One draft | Un borrador | 下書き1つ |
| `reply.options.lead` | An AI wrote these. Change whatever you would not say. | Los ha escrito una IA. Cambia lo que tú no dirías. | AIが書いたものです。自分なら言わないところは直してください。 |
| `reply.options.miss` | RUMU can miss a no, and so can the AI. If their message is one, the best reply is to accept it. | A RUMU se le puede escapar un no, y a la IA también. Si su mensaje lo es, lo mejor es aceptarlo. | RUMUもAIも、断りの言葉を見落とすことがあります。断られているなら、受けとめるのがいちばんの返信です。 |
| `reply.options.to` | Their message | Su mensaje | 相手のメッセージ |
| `reply.options.copy` | Copy | Copiar | コピー |
| `reply.options.copied` | Copied. Read it once more before you send it. | Copiado. Léelo otra vez antes de enviarlo. | コピーしました。送る前に、もう一度読んでみてください。 |
| `reply.options.copy.fail` | It could not be copied. Select the text and copy it yourself. | No se ha podido copiar. Selecciona el texto y cópialo tú. | コピーできませんでした。文章を選択してコピーしてください。 |
| `reply.options.up` | Sounds like me | Suena a mí | 自分らしい |
| `reply.options.down` | Not like me | No suena a mí | 自分らしくない |
| `reply.options.noted` | Noted on this device. Next time, drafts closer to you come first. | Anotado en este dispositivo. La próxima vez saldrán antes los que más se parezcan a ti. | この端末に記録しました。次は、あなたらしいものが先に並びます。 |
| `reply.options.sent.see` | See exactly | Ver exactamente | 内容を見る |
| `reply.went` | Sent: {list}. | Enviado: {list}. | 送ったもの：{list}。 |
| `reply.went.message` | their message | su mensaje | 相手のメッセージ |
| `reply.went.note` | what you added | lo que añadiste | あなたが書き加えたこと |
| `reply.went.before` | {n} lines just before it | {n} líneas justo anteriores | その直前の{n}行 |
| `reply.went.before.one` | 1 line just before it | 1 línea justo anterior | その直前の1行 |
| `reply.went.moments` | {n} earlier moments | {n} momentos anteriores | 以前の場面{n}つ |
| `reply.went.moments.one` | 1 earlier moment | 1 momento anterior | 以前の場面1つ |
| `reply.went.style` | how you write | cómo escribes | あなたの書き方 |
| `reply.went.them` | how they write | cómo escribe la otra persona | 相手の書き方 |
| `reply.went.evidence` | counts from this chat | recuentos de este chat | このトークの集計 |
| `reply.went.slang` | a list of current expressions | una lista de expresiones actuales | 最近の言いまわしのリスト |
| `reply.went.avoid` | drafts you had already seen | borradores que ya habías visto | すでに見た下書き |
| `reply.went.care` | the serious topics nearby | los temas serios cercanos | 近くにある大切に扱いたいテーマ |
| `reply.options.withheld` | {n} drafts were held back because they broke a rule. | {n} borradores no se muestran porque incumplían una regla. | ルールに合わなかったため、{n}つを表示していません。 |
| `reply.options.withheld.one` | 1 draft was held back because it broke a rule. | 1 borrador no se muestra porque incumplía una regla. | ルールに合わなかったため、1つを表示していません。 |
| `reply.options.why` | Why | Por qué | 理由 |
| `reply.options.again` | Try again | Probar otra vez | もう一度考える |
| `reply.options.again.meta` | Same message, three new drafts. Change the tone if you like. | El mismo mensaje, tres borradores nuevos. Cambia el tono si quieres. | 同じメッセージに、新しい下書きを3つ。感じを変えることもできます。 |
| `reply.options.own` | None of these? Write your own. You know them better than RUMU does. | ¿No te convence ninguno? Escribe el tuyo. Conoces a esa persona mejor que RUMU. | しっくりこなければ、自分の言葉で。相手のことは、RUMUよりあなたのほうがよく知っています。 |
| `reply.options.new` | Another message | Otro mensaje | 別のメッセージ |
| `reply.options.none.title` | None of the drafts passed the check. | Ningún borrador ha superado la comprobación. | 確認を通った下書きがありませんでした。 |
| `reply.options.none.body` | RUMU would rather show nothing than something it cannot stand behind. Try again, or write your own. | RUMU prefiere no enseñar nada antes que algo que no puede respaldar. Prueba otra vez o escribe la tuya. | 裏づけのないものを見せるより、何も見せないほうを選びました。もう一度試すか、自分の言葉で書いてみてください。 |
| `reply.reject.shape` | Not in a form RUMU can check | No tenía un formato que RUMU pueda comprobar | 確認できる形式ではなかった |
| `reply.reject.basis` | Did not rest on anything that was sent | No se apoyaba en nada de lo enviado | 送った内容に根拠がなかった |
| `reply.reject.language` | Was in the wrong language | Estaba en otro idioma | 言語がちがっていた |
| `reply.reject.private` | Contained private details or repeated an old message | Incluía datos privados o repetía un mensaje antiguo | 個人的な情報、または以前のメッセージのくり返しが含まれていた |
| `reply.reject.tactic` | Used pressure, a trick or a joke in the wrong place | Usaba presión, un truco o una broma fuera de lugar | 圧力やかけひき、場にそぐわない冗談が含まれていた |
| `reply.reject.number` | Used a number, date or time nobody gave it | Usaba un número, una fecha o una hora que nadie le dio | 伝えていない数字や日時を使っていた |
| `reply.reject.invented` | Made something up about you | Se inventaba algo sobre ti | あなたについて、事実でないことを書いていた |
| `reply.reject.claim` | Promised an effect or claimed to know their feelings | Prometía un efecto o decía saber qué siente la otra persona | 効果を約束したり、相手の気持ちを決めつけたりしていた |
| `reply.reject.style` | Did not sound like you at all | No sonaba nada a ti | あなたの書き方と大きくちがっていた |
| `reply.reject.duplicate` | Said the same as another one | Decía lo mismo que otro | ほかの下書きと同じ内容だった |

What a draft rests on, behind `rests.show`:

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `reply.basis.style` | From how you write | De cómo escribes | あなたの書き方から |
| `reply.basis.moment` | From an earlier moment, {date} | De un momento anterior, {date} | 以前の場面から（{date}） |
| `reply.basis.evidence` | From the counts in this chat | De los recuentos de este chat | このトークの集計から |
| `reply.basis.incoming` | From their message | De su mensaje | 相手のメッセージから |
| `reply.basis.note` | From what you added | De lo que has añadido | あなたが書き加えたことから |
| `reply.basis.gone` | That moment is no longer in this chat. | Ese momento ya no está en este chat. | その場面は、このトークにもうありません。 |

### 9.7 A screenshot

The picture is content like any other, and it can show more than words: a photo, a name, other
notifications. So it is shown first, scaled down and stripped of its hidden data (place, time,
phone model) on the device; it can be trimmed; and the agreement is for that one picture, every time. What comes back is text for the person to correct. Only the corrected text goes on.

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `reply.shot.title` | Read a screenshot | Leer una captura | スクリーンショットを読みとる |
| `reply.shot.lead` | To turn it into text, RUMU sends the picture to an AI. This is all of it. | Para convertirla en texto, RUMU envía la imagen a una IA. Aquí la ves entera. | 文字に変えるために、画像をAIに送ります。送るのは、ここに見えている全体です。 |
| `reply.shot.pick` | Choose a screenshot | Elegir una captura | スクリーンショットを選ぶ |
| `reply.shot.pick.meta` | You will see it here before anything is sent. | La verás aquí antes de que se envíe nada. | 送る前に、ここで確認できます。 |
| `reply.shot.tall` | This picture is very long, so its text will be hard to read. Trim it, or use a shorter one. | Esta imagen es muy larga y costará leer el texto. Recórtala o usa una más corta. | 縦に長い画像なので、文字が読みにくくなります。切りとるか、短いものを使ってください。 |
| `reply.shot.paste` | Pasting the message instead is more private. | Pegar el mensaje es más privado. | メッセージを貼りつけるほうが、送る情報は少なくてすみます。 |
| `reply.shot.alt` | The picture that would be sent | La imagen que se enviaría | 送る画像 |
| `reply.shot.trim` | Trim it: a name or photo at the top is not needed. | Recórtala: el nombre o la foto de arriba no hacen falta. | 上にある名前や写真は必要ありません。切りとってください。 |
| `reply.shot.trim.top` | Cut from the top | Recortar por arriba | 上を切りとる |
| `reply.shot.trim.bottom` | Cut from the bottom | Recortar por abajo | 下を切りとる |
| `reply.shot.other` | It may show the other person, who has not agreed to this. RUMU cannot cover anything in a picture. | Puede mostrar a la otra persona, que no ha dado su permiso. RUMU no puede tapar nada en una imagen. | 相手が写っているかもしれませんが、相手はこのことに同意していません。画像の中を自動で隠すことはできません。 |
| `reply.shot.where` | It goes to the RUMU server at {host}, which passes it to an AI model made by Anthropic. It is sent once, and RUMU does not keep it there. | Va al servidor de RUMU en {host}, que la pasa a un modelo de IA de Anthropic. Se envía una vez y RUMU no la guarda allí. | RUMUのサーバー（{host}）に送り、そこからAnthropicのAIモデルに渡します。送るのは1回だけで、RUMUのサーバーには保存しません。 |
| `reply.shot.clean` | Hidden data such as place and time has been removed. | Se han eliminado los datos ocultos, como el lugar y la hora. | 撮影場所や日時などの隠れた情報は、取り除いてあります。 |
| `reply.shot.agree` | Send this picture | Enviar esta imagen | この画像を送る |
| `reply.shot.change` | Another picture | Otra imagen | 別の画像 |
| `reply.shot.reading` | Reading the picture | Leyendo la imagen | 画像を読みとっています |
| `reply.shot.check.title` | Is this what it says? | ¿Pone esto? | この内容で合っていますか？ |
| `reply.shot.check.lead` | An AI read it and can get words or people wrong. Correct it before going on. | La ha leído una IA y puede confundir palabras o personas. Corrígelo antes de seguir. | AIが読みとったため、言葉や人をまちがえることがあります。進む前に直してください。 |
| `reply.shot.who` | Who wrote it | Quién lo escribió | 書いた人 |
| `reply.shot.who.unknown` | Not sure | No está claro | 不明 |
| `reply.shot.who.pick` | Say who wrote each message. | Indica quién escribió cada mensaje. | それぞれのメッセージを書いた人を選んでください。 |
| `reply.shot.text` | Message {n} | Mensaje {n} | メッセージ{n} |
| `reply.shot.remove` | Remove message {n} | Quitar el mensaje {n} | メッセージ{n}を外す |
| `reply.shot.use` | Use this text | Usar este texto | この内容を使う |
| `reply.shot.last` | RUMU drafts an answer to their last message. The rest is context. | RUMU prepara la respuesta a su último mensaje. Lo demás es contexto. | 相手の最後のメッセージへの返信を考えます。その前は、流れをつかむために使います。 |
| `reply.shot.nothem` | There is no message of theirs here to answer. | Aquí no hay ningún mensaje suyo al que responder. | 返信する相手のメッセージが見あたりません。 |
| `reply.shot.none.title` | No messages were found in this picture. | No se han encontrado mensajes en esta imagen. | この画像にメッセージは見つかりませんでした。 |
| `reply.shot.none.body` | Try a clearer screenshot of the chat, or paste the message. | Prueba con una captura más clara del chat o pega el mensaje. | トークがはっきり写った画像を選ぶか、メッセージを貼りつけてください。 |
| `reply.shot.bad.title` | This picture could not be opened. | No se ha podido abrir esta imagen. | この画像を開けませんでした。 |
| `reply.shot.bad.body` | Choose a screenshot saved as an image, or paste the message. | Elige una captura guardada como imagen o pega el mensaje. | 画像として保存したスクリーンショットを選ぶか、メッセージを貼りつけてください。 |

### 9.8 Without the service

With no service connected, or offline, the screen keeps its other half: the stop coach, the counts and
the earlier moments all live on the device. It says plainly which part is missing. The reason
is one of `reply.off.unset`, `reply.off.offline`, `reply.off.down`; the button is `narr.off.check`.

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `reply.off.title` | No drafts right now. | Ahora mismo no hay borradores. | いまは下書きを作れません。 |
| `reply.off.unset` | This copy of RUMU has no writing service connected. What your chat shows still works. | Esta versión de RUMU no tiene conectado el servicio que los escribe. Lo que muestra tu chat sí funciona. | このRUMUには、文章を書くサービスがつながっていません。トークからわかることは見られます。 |
| `reply.off.offline` | You are offline. What your chat shows still works. | No tienes conexión. Lo que muestra tu chat sí funciona. | オフラインです。トークからわかることは見られます。 |
| `reply.off.down` | The writing service is not answering. Nothing was sent. What your chat shows still works. | El servicio que los escribe no responde. No se ha enviado nada. Lo que muestra tu chat sí funciona. | 文章を書くサービスから応答がありません。何も送っていません。トークからわかることは見られます。 |
| `reply.off.shot` | Reading a screenshot is not available right now. Paste the message instead. | Ahora mismo no se pueden leer capturas. Pega el mensaje. | いまはスクリーンショットを読みとれません。メッセージを貼りつけてください。 |
| `reply.local.title` | What your chat shows | Lo que muestra tu chat | トークからわかること |
| `reply.local.lead` | No drafts, but this may help you write your own. All of it stays on this device. | Sin borradores, pero esto puede ayudarte a escribir el tuyo. Todo se queda en este dispositivo. | 下書きはありませんが、自分で書くときの参考になります。すべてこの端末の中だけの情報です。 |
| `reply.local.moments` | What you wrote in moments like this | Lo que escribiste en momentos parecidos | 似た場面であなたが送った返信 |
| `reply.local.moments.none` | RUMU found no earlier moment like this one. | RUMU no ha encontrado ningún momento parecido. | 似た場面は見つかりませんでした。 |
| `reply.local.evidence.none` | Not enough messages for counts that mean anything. | No hay mensajes suficientes para que los recuentos digan algo. | 意味のある集計をするには、メッセージが足りません。 |
| `reply.local.nochat` | Choose a chat to see what it shows about moments like this. | Elige un chat para ver qué muestra sobre momentos así. | トークを選ぶと、似た場面についてわかることを表示します。 |

### 9.9 When it does not work

The codes are the same as for the written report (8.12). Use `reply.err.<code>` where it is listed here,
because the other text talks about a report; for the rest (`bad_request`, `rate_limited`, `origin_not_allowed`,
`network`, `unreadable`, and `upstream_failed.body`) `narr.err.*` already says the right thing. When every draft was withheld, that is not
an error: use `reply.options.none.*`.

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `reply.err.too_large.title` | There is too much here for one request. | Hay demasiado contenido para una sola petición. | 1回で送れる量を超えています。 |
| `reply.err.too_large.body` | Switch off a part or shorten the message, then try again. | Quita alguna parte o acorta el mensaje e inténtalo de nuevo. | 一部を外すか、メッセージを短くして、もう一度お試しください。 |
| `reply.err.budget_exhausted.title` | No more drafts can be made today. | Hoy ya no se pueden preparar más borradores. | 今日はこれ以上、下書きを作れません。 |
| `reply.err.budget_exhausted.body` | RUMU has a daily limit on what it spends, and it has been reached. Tomorrow it works again. | RUMU tiene un límite de gasto diario y ya se ha alcanzado. Mañana vuelve a funcionar. | RUMUの1日の利用上限に達しました。明日になれば、また使えます。 |
| `reply.err.upstream_failed.title` | The AI did not return any drafts. | La IA no ha devuelto ningún borrador. | AIから下書きが返ってきませんでした。 |
| `reply.err.refused.title` | The AI declined to draft a reply to this. | La IA no ha querido preparar una respuesta a esto. | AIがこの返信を書くことを控えました。 |
| `reply.err.refused.body` | That can happen when a message touches a difficult topic. It is not a judgement of you. | Puede pasar cuando un mensaje toca un tema delicado. No es un juicio sobre ti. | むずかしい話題が含まれていると、起こることがあります。あなたへの評価ではありません。 |
| `reply.err.timeout.title` | The drafts are taking too long. | Los borradores están tardando demasiado. | 時間がかかりすぎています。 |
| `reply.err.timeout.body` | RUMU stopped waiting. Try again in a few minutes. | RUMU ha dejado de esperar. Inténtalo de nuevo en unos minutos. | 待つのを中止しました。数分後に、もう一度お試しください。 |
| `reply.err.not_saved.title` | These drafts could not be saved on this device. | Estos borradores no se han podido guardar en este dispositivo. | この下書きを端末に保存できませんでした。 |
| `reply.err.not_saved.body` | You can still copy them now. They will be gone when you leave this page. | Puedes copiarlos ahora. Al salir de esta página se perderán. | いまならコピーできます。このページを離れると消えます。 |

### 9.10 Settings

One row per chat that skips the preview. Taking it back means that the preview is shown again.

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `settings.reply.title` | Replies | Respuestas | 返信 |
| `settings.reply.on` | The preview is skipped since {date}. | La página de revisión se salta desde el {date}. | {date}から、送る内容の確認を省略しています。 |
| `settings.reply.none` | RUMU shows what is sent every time. | RUMU enseña siempre lo que se envía. | 送る内容を毎回確認しています。 |
| `settings.reply.revoke` | Show it again | Volver a mostrarla | また確認する |
| `settings.reply.revoke.done` | Done. RUMU will show you what is sent from this chat before sending it. | Hecho. RUMU te enseñará lo que se envía de este chat antes de enviarlo. | 変更しました。このトークの内容を送る前に、毎回確認します。 |

## 10. Section 4: getting in, coming back, taking it with you

### 10.1 Where to start

One screen after the age gate, once. Three doors, and each one ends in a result, not in another
explanation. No tour, no carousel, no permission prompt. When there is no writing service, or no
connection, the second door has nothing to give without a chat: it stays, says why, cannot be pressed, and
moves to the end. The third opens the sample's overview at
once: RUMU knows who "you" is in its own sample. Every screen of the sample carries `sample.note`.

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `start.title` | Where do you want to start? | ¿Por dónde quieres empezar? | 何から始めますか？ |
| `start.chat` | Add my chat | Añadir mi chat | 自分のトークを追加する |
| `start.chat.meta` | See what the numbers say. You need the exported file, and RUMU shows you how to get it. | Mira lo que dicen los números. Hace falta el archivo exportado; RUMU te explica cómo conseguirlo. | 数字でふり返ります。書き出したファイルが必要ですが、手順はRUMUが案内します。 |
| `start.reply` | Answer one message | Responder a un mensaje | 1通のメッセージに返信する |
| `start.reply.meta` | Paste it and get three drafts. No chat needed. | Pégalo y recibe tres borradores. No hace falta ningún chat. | 貼りつけると、下書きが3つできます。トークの追加はいりません。 |
| `start.reply.unset` | This copy of RUMU has no writing service connected, so it cannot draft replies. | Esta versión de RUMU no tiene conectado el servicio que escribe, así que no puede preparar respuestas. | このRUMUには、文章を書くサービスがつながっていないため、下書きは作れません。 |
| `start.reply.offline` | This needs a connection, and you are offline. | Esto necesita conexión y ahora no tienes. | 接続が必要ですが、いまはオフラインです。 |
| `start.sample` | Look around first | Echar un vistazo primero | まずは見てみる |
| `start.sample.meta` | A made-up chat between two fictional people, ready to read. | Un chat inventado entre dos personas ficticias, listo para leer. | 架空の2人の作りもののトークを、すぐに見られます。 |
| `sample.note` | This is a sample. The two people are made up, the counting is real. | Esto es un ejemplo. Las dos personas son inventadas; el recuento es de verdad. | これはサンプルです。2人は架空の人物ですが、集計は実際に行っています。 |

### 10.2 How to export, app by app

`#/guide/<app>`. A list of the four apps, then numbered steps for the device in hand (guessed, and changeable
with a `.seg`), what the file is, and the one thing that most often goes wrong. It ends in the
file picker itself.

> **Verify on real phones before the store.** Every menu name below is written from memory of
> these apps, not checked against a current version. Where to look: WhatsApp Help Centre "How to
> export your chat history", LINE Help "Save chat history", Telegram Desktop's own export
> dialog, Instagram Help "Export your information". The screen itself says that menus move.

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `guide.title` | Export from {app} | Exportar desde {app} | {app}から書き出す |
| `guide.device` | Your device | Tu dispositivo | お使いの端末 |
| `guide.ios` | iPhone | iPhone | iPhone |
| `guide.android` | Android | Android | Android |
| `guide.moved` | Menus move. If a name here is different on your phone, look for one that means the same. | Los menús cambian. Si en tu móvil un nombre es distinto, busca uno que signifique lo mismo. | メニューの名前は変わることがあります。見つからないときは、同じ意味のものを探してください。 |
| `guide.trouble` | If it does not work | Si no funciona | うまくいかないとき |
| `guide.then` | Got the file? Choose it here. | ¿Ya tienes el archivo? Elígelo aquí. | ファイルができたら、ここで選んでください。 |
| `guide.whatsapp.ios.1` | Open the chat in WhatsApp and tap the name at the top. | Abre el chat en WhatsApp y toca el nombre, arriba. | WhatsAppでトークを開き、上の名前をタップします。 |
| `guide.whatsapp.ios.2` | Scroll down and tap Export Chat. | Baja y toca Exportar chat. | 下にスクロールして「チャットをエクスポート」をタップします。 |
| `guide.whatsapp.ios.3` | Choose Without Media. | Elige Sin archivos. | 「メディアなし」を選びます。 |
| `guide.whatsapp.ios.4` | Choose Save to Files. You get a .zip: leave it as it is. | Elige Guardar en Archivos. Es un .zip: déjalo tal cual. | 「“ファイル”に保存」を選びます。.zipのままで大丈夫です。 |
| `guide.whatsapp.android.1` | Open the chat in WhatsApp and tap ⋮ at the top. | Abre el chat en WhatsApp y toca ⋮, arriba. | WhatsAppでトークを開き、上の「⋮」をタップします。 |
| `guide.whatsapp.android.2` | Tap More, then Export chat. | Toca Más y luego Exportar chat. | 「その他」→「チャットをエクスポート」をタップします。 |
| `guide.whatsapp.android.3` | Choose Without media. | Elige Sin archivos. | 「メディアなし」を選びます。 |
| `guide.whatsapp.android.4` | Save the file on your phone or in your Drive. | Guarda el archivo en el móvil o en tu Drive. | ファイルをスマホかドライブに保存します。 |
| `guide.whatsapp.trouble` | If exporting is blocked, someone in the chat has turned on advanced chat privacy. RUMU does not get around that. | Si no deja exportar, alguien del chat ha activado la privacidad avanzada. RUMU no se la salta. | 書き出せない場合は、トークのどちらかが「チャットの高度なプライバシー」をオンにしています。RUMUはそれを回避しません。 |
| `guide.line.phone.1` | Open the chat in LINE and tap ≡ at the top. | Abre el chat en LINE y toca ≡, arriba. | LINEでトークを開き、上の「≡」をタップします。 |
| `guide.line.phone.2` | Tap Settings, then Export chat history. | Toca Ajustes y luego Exportar historial del chat. | 「設定」→「トーク履歴を送信」をタップします。 |
| `guide.line.phone.3` | Save the .txt file on your phone. | Guarda el archivo .txt en el móvil. | .txtファイルをスマホに保存します。 |
| `guide.line.trouble` | LINE exports what is on this phone. After changing phones, older messages may be missing. | LINE exporta lo que hay en este móvil. Si has cambiado de teléfono, pueden faltar mensajes antiguos. | 書き出されるのは、このスマホにあるトークだけです。機種変更をした場合、古いメッセージがないことがあります。 |
| `guide.telegram.computer.1` | Open Telegram Desktop on a computer. The phone app cannot export. | Abre Telegram Desktop en un ordenador. La app del móvil no puede exportar. | パソコンでTelegram Desktopを開きます。スマホのアプリでは書き出せません。 |
| `guide.telegram.computer.2` | Open the chat, click ⋮ and then Export chat history. | Abre el chat, pulsa ⋮ y luego Exportar historial del chat. | トークを開き、「⋮」→「チャット履歴をエクスポート」をクリックします。 |
| `guide.telegram.computer.3` | Untick photos, videos and files. As the format, choose JSON. | Desmarca fotos, vídeos y archivos. Como formato, elige JSON. | 写真、動画、ファイルのチェックを外し、形式は「JSON」を選びます。 |
| `guide.telegram.computer.4` | Choose result.json here, on the computer or after sending it to your phone. | Elige aquí result.json, en el ordenador o después de pasarlo al móvil. | できたresult.jsonをここで選びます。パソコンのままでも、スマホに送ってからでも使えます。 |
| `guide.telegram.trouble` | If you get a web page instead, the format was HTML. Export again and choose JSON. | Si sale una página web, el formato era HTML. Exporta otra vez y elige JSON. | Webページができた場合は、形式がHTMLになっています。JSONを選んで、もう一度書き出してください。 |
| `guide.instagram.phone.1` | In Instagram, open your profile, tap ≡ and then Accounts Centre. | En Instagram, abre tu perfil, toca ≡ y luego Centro de cuentas. | Instagramでプロフィールを開き、「≡」→「アカウントセンター」をタップします。 |
| `guide.instagram.phone.2` | Tap Your information and permissions, then Export your information. | Toca Tu información y permisos y luego Exportar tu información. | 「あなたの情報とアクセス許可」→「情報をエクスポート」をタップします。 |
| `guide.instagram.phone.3` | Choose only Messages, all dates, and JSON as the format. | Elige solo Mensajes, todas las fechas y el formato JSON. | 「メッセージ」だけを選び、期間は全期間、形式は「JSON」にします。 |
| `guide.instagram.phone.4` | Instagram tells you when the file is ready, sometimes much later. Download the .zip and choose it here. | Instagram te avisa cuando el archivo está listo, a veces bastante más tarde. Descarga el .zip y elígelo aquí. | 準備ができるとInstagramから知らせが届きます。時間がかかることもあります。.zipをダウンロードして、ここで選んでください。 |
| `guide.instagram.trouble` | That file holds all your conversations. RUMU reads the list on this device, you pick one, and the others are not kept. | Ese archivo contiene todas tus conversaciones. RUMU lee la lista en este dispositivo, tú eliges una y las demás no se guardan. | このファイルには、すべての会話が入っています。一覧はこの端末の中で読みとり、選んだものだけを保存します。 |

Several chats in one file (Instagram always, Telegram when the whole account was exported):

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `pick.title` | Which chat? | ¿Qué chat? | どのトークですか？ |
| `pick.lead` | This file holds {n} chats between two people. Choose one. The others are not stored. | En este archivo hay {n} chats entre dos personas. Elige uno. Los demás no se guardan. | このファイルには、2人のトークが{n}件あります。1つ選んでください。ほかは保存しません。 |
| `pick.meta` | {n} messages, until {date} | {n} mensajes, hasta el {date} | {n}件・最後は{date} |
| `pick.meta.one` | 1 message, on {date} | 1 mensaje, el {date} | 1件・{date} |
| `pick.search` | Search by name | Buscar por nombre | 名前で探す |
| `pick.search.none` | No chat with that name. | No hay ningún chat con ese nombre. | その名前のトークはありません。 |
| `pick.groups` | {n} group chats are left out. RUMU reads chats between two people. | Se han dejado fuera {n} chats de grupo. RUMU lee chats entre dos personas. | グループトーク{n}件は除いています。RUMUは2人のトーク専用です。 |
| `pick.groups.one` | 1 group chat is left out. RUMU reads chats between two people. | Se ha dejado fuera 1 chat de grupo. RUMU lee chats entre dos personas. | グループトーク1件は除いています。RUMUは2人のトーク専用です。 |
| `pick.solo` | {n} chats are left out because only one person wrote in them. | Se han dejado fuera {n} chats en los que solo escribió una persona. | 1人だけが書いたトーク{n}件は除いています。 |
| `pick.solo.one` | 1 chat is left out because only one person wrote in it. | Se ha dejado fuera 1 chat en el que solo escribió una persona. | 1人だけが書いたトーク1件は除いています。 |
| `progress.long` | This is a very long chat. It can take a minute. | Es un chat muy largo. Puede tardar un minuto. | とても長いトークなので、1分ほどかかることがあります。 |
| `err.html.title` | This export is made of web pages. RUMU needs JSON. | Esta exportación está hecha de páginas web. RUMU necesita JSON. | Webページ形式で書き出されています。RUMUにはJSON形式が必要です。 |
| `err.html.body` | Instagram and Telegram choose web pages (HTML) by themselves. Export again and set the format to JSON. | Instagram y Telegram eligen páginas web (HTML) por su cuenta. Exporta otra vez y pon el formato JSON. | InstagramとTelegramは、最初からWebページ（HTML）が選ばれています。形式を「JSON」に変えて、もう一度書き出してください。 |
| `err.nochats.title` | There is no chat between two people in this file. | En este archivo no hay ningún chat entre dos personas. | このファイルに、2人のトークはありません。 |
| `err.nochats.body` | Group chats are not supported. Check that Messages was included in the export. | No funciona con chats de grupo. Comprueba que la exportación incluye los mensajes. | グループトークには対応していません。書き出すときに「メッセージ」が含まれていたか確かめてください。 |

### 10.3 A newer export of a chat you already have

Asked when the file and a stored chat of the same app have the same two names. If messages are in both, "Update it"
comes first; if none is, the names may belong to two different people, so the words are `merge.apart.*` and "Keep both"
comes first. When the file holds nothing the stored chat lacks, there is no question, only `merge.none` on the overview.
Updating never drops a stored message: one missing from the newer file stays, one that was edited or deleted since is
shown as it is now. Drafts, the written report and the agreements stay; the report says how many messages came after it.
`merge.clock` appears only when the two files were written in different time zones.

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `merge.title` | You already have this chat. | Ya tienes este chat. | このトークはすでにあります。 |
| `merge.body` | This looks like another export of your chat with {name}. Updating adds what is new. A message that was edited or deleted in the meantime changes here too. Everything else stays as it is. | Parece otra exportación de tu chat con {name}. Al actualizar se añade lo nuevo. Un mensaje editado o eliminado entretanto cambia también aquí. Todo lo demás se queda como está. | {name}とのトークを、もう一度書き出したもののようです。更新すると、新しい分が追加されます。その間に編集・削除されたメッセージは、ここでも同じように変わります。ほかはそのまま残ります。 |
| `merge.count` | New messages: {n}. Already here: {m}. | Mensajes nuevos: {n}. Ya estaban aquí: {m}. | 新しいメッセージ：{n}件。すでにあるもの：{m}件。 |
| `merge.count.changed` | Edited or deleted since: {n}. | Editados o eliminados desde entonces: {n}. | その間に編集・削除されたもの：{n}件。 |
| `merge.clock` | The two exports come from different time zones. The times in the new one are moved to match the one you have. | Las dos exportaciones vienen de zonas horarias distintas. Las horas de la nueva se ajustan a las de la que ya tienes. | 2つのファイルは、別のタイムゾーンで書き出されています。新しいほうの時刻は、すでにあるほうに合わせます。 |
| `merge.dates` | In the chat you have, days and months were read the wrong way round. Updating puts them right. | En el chat que tienes, los días y los meses se leyeron al revés. Al actualizar se corrige. | すでにあるトークでは、月と日が逆に読まれていました。更新すると直ります。 |
| `merge.apart.title` | You have a chat with the same two names. | Ya tienes un chat con los mismos dos nombres. | 同じ2人の名前のトークがあります。 |
| `merge.apart.body` | No message is in both. It can be someone else with the same name, or another stretch of the same chat. Only you can tell. | Ningún mensaje está en los dos. Puede ser otra persona con el mismo nombre u otra parte del mismo chat. Solo tú puedes saberlo. | 両方に入っているメッセージはありません。同じ名前の別の人か、同じトークの別の期間かもしれません。わかるのはあなただけです。 |
| `merge.update` | Update it | Actualizarlo | 更新する |
| `merge.keep` | Keep both | Conservar los dos | 別々に残す |
| `merge.join` | Put them together | Juntarlos | 1つにまとめる |
| `merge.done` | {n} new messages added. {m} were already here. | {n} mensajes nuevos añadidos. {m} ya estaban aquí. | 新しいメッセージを{n}件追加しました。{m}件はすでにありました。 |
| `merge.done.one` | 1 new message added. {m} were already here. | 1 mensaje nuevo añadido. {m} ya estaban aquí. | 新しいメッセージを1件追加しました。{m}件はすでにありました。 |
| `merge.none` | Nothing new. All {m} messages were already here. | Nada nuevo. Los {m} mensajes ya estaban aquí. | 新しいメッセージはありません。{m}件はすべて追加済みです。 |
| `merge.changed` | {n} had been edited or deleted in the meantime. They are changed here too. | {n} se habían editado o eliminado entretanto. Aquí también han cambiado. | {n}件は、その間に編集または削除されていたので、ここでも変更しました。 |
| `merge.changed.one` | 1 had been edited or deleted in the meantime. It is changed here too. | 1 se había editado o eliminado entretanto. Aquí también ha cambiado. | 1件は、その間に編集または削除されていたので、ここでも変更しました。 |
| `merge.report` | Written before {n} more messages were added. | Escrito antes de añadir {n} mensajes más. | このあとに追加された{n}件は含まれていません。 |
| `merge.report.one` | Written before 1 more message was added. | Escrito antes de añadir 1 mensaje más. | このあとに追加された1件は含まれていません。 |
| `chats.update` | Add a newer export | Añadir una exportación más reciente | 新しく書き出したファイルを追加 |

### 10.4 History

`#/history`, reached from the reply screen and from Settings. Drafts and written reports, newest first. A row
opens the stored result as it was; nothing is sent. The line about the stored copy says how long: until
the person deletes it. No streaks, no counts of use, no "you have not opened RUMU for a while".

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `history.title` | History | Historial | 履歴 |
| `history.lead` | What you asked RUMU to write. It stays on this device until you delete it. | Lo que le has pedido a RUMU que escriba. Se queda en este dispositivo hasta que lo borres. | RUMUに頼んで書いたものです。削除するまで、この端末に残ります。 |
| `history.open` | Earlier drafts | Borradores anteriores | これまでの下書き |
| `history.filter` | Show | Mostrar | 表示 |
| `history.all` | Everything | Todo | すべて |
| `history.nochat` | Without a chat | Sin chat | トークなし |
| `history.reply.meta` | {date} · {name} · {vibe} | {date} · {name} · {vibe} | {date}・{name}・{vibe} |
| `history.report.meta` | {date} · {name} · Written report | {date} · {name} · Informe escrito | {date}・{name}・文章のレポート |
| `history.seen` | From {date}. Opening it sends nothing. | Del {date}. Abrirlo no envía nada. | {date}のものです。開いても、何も送りません。 |
| `history.copied` | You copied this one | Copiaste este | コピーした下書き |
| `history.reuse` | Use this message again | Usar este mensaje otra vez | このメッセージをもう一度使う |
| `history.delete` | Delete this | Borrar esto | これを削除 |
| `history.delete.title` | Delete these drafts? | ¿Borrar estos borradores? | この下書きを削除しますか？ |
| `history.delete.body` | Their message and the drafts will be removed from this device. This cannot be undone. | Su mensaje y los borradores se eliminarán de este dispositivo. No se puede deshacer. | 相手のメッセージと下書きがこの端末から消えます。元に戻せません。 |
| `history.delete.yes` | Delete | Borrar | 削除する |
| `history.delete.no` | Keep them | Conservarlos | 残しておく |
| `history.clear` | Clear the history | Borrar el historial | 履歴をすべて削除 |
| `history.clear.title` | Clear the whole history? | ¿Borrar todo el historial? | 履歴をすべて削除しますか？ |
| `history.clear.body` | Every draft and every written report will be removed from this device. Your chats and their numbers stay. | Se eliminarán de este dispositivo todos los borradores y todos los informes escritos. Tus chats y sus números se quedan. | すべての下書きと文章のレポートがこの端末から消えます。トークと集計結果は残ります。 |
| `history.clear.yes` | Clear it | Borrarlo | すべて削除する |
| `history.clear.no` | Keep it | Conservarlo | 残しておく |
| `history.clear.done` | The history is empty. | El historial está vacío. | 履歴を空にしました。 |
| `history.empty.title` | Nothing here yet. | Todavía no hay nada. | まだ何もありません。 |
| `history.empty.body` | Drafts and written reports are kept here once you have made some. | Aquí se guardan los borradores y los informes escritos cuando los haya. | 下書きや文章のレポートを作ると、ここに残ります。 |

### 10.5 A copy of my data

One file, made on the device, with everything RUMU stores: chats, numbers, reports, drafts,
agreements, settings. It holds the other person's words in plain text, so the warning comes before the
file and not after. It can be read back under "Add a chat": chats already there are left alone, and
agreements are never restored, because a yes given on another phone months ago is not a yes today.

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `data.copy` | Save a copy of my data | Guardar una copia de mis datos | データのコピーを保存 |
| `data.copy.meta` | One file with everything RUMU keeps on this device. | Un archivo con todo lo que RUMU guarda en este dispositivo. | RUMUがこの端末に保存しているすべてを、1つのファイルにします。 |
| `data.copy.title` | Before you save it | Antes de guardarla | 保存する前に |
| `data.copy.body` | The file holds your chats as plain text, the other person’s messages included. Anyone who opens it can read them, so keep it somewhere safe. | El archivo contiene tus chats como texto normal, también los mensajes de la otra persona. Quien lo abra puede leerlos, así que guárdalo en un sitio seguro. | ファイルには、相手のメッセージも含めたトークが、だれでも読める文字のまま入ります。開いた人は読めてしまうので、安全な場所に保管してください。 |
| `data.copy.back` | To bring it back, here or on another device, choose this file under Add a chat. | Para recuperarla, aquí o en otro dispositivo, elige este archivo en Añadir un chat. | 元に戻すときは、この端末でも別の端末でも、「トークを追加」でこのファイルを選んでください。 |
| `data.copy.yes` | Save the file | Guardar el archivo | ファイルを保存 |
| `data.copy.busy` | Making the file | Creando el archivo | ファイルを作っています |
| `data.copy.done` | The file is ready: {file} | El archivo está listo: {file} | ファイルができました：{file} |
| `data.back.done` | {n} chats are back. RUMU will ask again before sending anything from them. | Has recuperado {n} chats. RUMU volverá a preguntarte antes de enviar nada de ellos. | {n}件のトークを元に戻しました。内容を送る前に、もう一度確認します。 |
| `data.back.done.one` | 1 chat is back. RUMU will ask again before sending anything from it. | Has recuperado 1 chat. RUMU volverá a preguntarte antes de enviar nada de él. | 1件のトークを元に戻しました。内容を送る前に、もう一度確認します。 |
| `data.back.some` | {n} were already here and stay as they are. | {n} ya estaban aquí y se quedan como están. | {n}件はすでにあるため、そのままにしました。 |
| `data.back.some.one` | 1 was already here and stays as it is. | 1 ya estaba aquí y se queda como está. | 1件はすでにあるため、そのままにしました。 |
| `data.back.bad.title` | This copy of RUMU’s data could not be used. | No se ha podido usar esta copia de datos de RUMU. | このRUMUのコピーは使えませんでした。 |
| `data.back.bad.body` | The file is damaged, or a newer version of RUMU made it. Nothing on this device was changed. | El archivo está dañado o lo hizo una versión más reciente de RUMU. No se ha cambiado nada en este dispositivo. | ファイルが壊れているか、新しいバージョンのRUMUで作られたものです。この端末のデータは変わっていません。 |
| `data.copy.fail` | The file could not be made. Nothing was changed. | No se ha podido crear el archivo. No se ha cambiado nada. | ファイルを作れませんでした。データはそのままです。 |

### 10.6 Settings, complete

Order: language; your data (what is stored, history, a copy, delete everything); what you agreed to (written reports,
replies); what you said about drafts; the promise; about.

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `settings.voice.title` | What you said about drafts | Lo que has dicho de los borradores | 下書きへの評価 |
| `settings.voice.count` | {n} drafts marked as like you or not like you | {n} borradores marcados como tuyos o no | 自分らしいかどうかを記録した下書き：{n}件 |
| `settings.voice.count.one` | 1 draft marked as like you or not like you | 1 borrador marcado como tuyo o no | 自分らしいかどうかを記録した下書き：1件 |
| `settings.voice.none` | Nothing marked yet. | Todavía no has marcado nada. | まだ記録はありません。 |
| `settings.voice.meta` | Used only on this device, to order the next drafts. | Solo se usa en este dispositivo, para ordenar los próximos borradores. | この端末の中で、次の下書きの並び順を決めるためだけに使います。 |
| `settings.voice.clear` | Forget them | Olvidarlos | 消す |
| `settings.voice.done` | Forgotten. | Olvidados. | 消しました。 |
| `settings.privacy` | Privacy policy | Política de privacidad | プライバシーポリシー |
| `settings.terms` | Terms of use | Condiciones de uso | 利用規約 |
| `settings.support` | Help and contact | Ayuda y contacto | ヘルプ・お問い合わせ |

### 10.7 When a limit is reached

Two more words for the limits of the writing service, shared by reports, replies and screenshots. A client is one
network address, so people at home or on a campus can share one allowance: the text says "this
connection", not "you".

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `narr.err.rate_limited.day.title` | That is all for today from this connection. | Por hoy es todo desde esta conexión. | この接続から使える分は、今日はここまでです。 |
| `narr.err.rate_limited.day.body` | Each connection has a share per day, so that one cannot use it up for everyone. | Cada conexión tiene una parte al día, para que ninguna la agote por las demás. | 一部の接続だけで使い切らないように、接続ごとに1日の上限を設けています。 |
| `narr.err.retry_in.hours` | You can try again in about {n} hours. | Puedes intentarlo de nuevo en unas {n} horas. | およそ{n}時間後に、もう一度試せます。 |

## 11. Section 5: inside the iPhone app

The same app, plus what only the phone can offer. The words of the share extension and the camera
sentence are copied into `native/` from here; iOS shows them, not RUMU's own pages.

### 11.1 Sharing something into RUMU

The extension keeps the file for the app and does nothing else: it reads nothing and sends nothing. iOS
gives an extension no proper way to open its app, so the text asks the person to. In the app, a shared
file waits as one line above the current screen until it is opened or thrown away.

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `native.share.ready` | Ready. Open RUMU to go on. | Listo. Abre RUMU para seguir. | 準備ができました。RUMUを開いて続けてください。 |
| `native.share.kept` | It waits on this phone, unread and unsent. If you do not open RUMU within a day, it is thrown away instead of read. | Espera en este teléfono, sin leerse ni enviarse. Si no abres RUMU en un día, se descarta en vez de leerse. | 読みとりも送信もせずに、このスマホで待っています。1日以内にRUMUを開かなかった場合は、読みとらずに破棄します。 |
| `native.share.single` | Share one thing at a time: a chat export, a picture or a text. | Comparte una sola cosa a la vez: un chat exportado, una imagen o un texto. | 一度に共有できるのは1つだけです。書き出したトーク、画像、テキストのどれかを選んでください。 |
| `native.share.wrong` | RUMU can take a chat export (.zip, .txt or .json), a picture or a text. | RUMU admite un chat exportado (.zip, .txt o .json), una imagen o un texto. | RUMUが受けとれるのは、書き出したトーク（.zip、.txt、.json）、画像、テキストです。 |
| `native.share.big` | This is too large for RUMU. | Es demasiado grande para RUMU. | 大きすぎて、RUMUでは扱えません。 |
| `native.share.fail` | It could not be handed to RUMU. Open RUMU and choose the file there. | No se ha podido pasar a RUMU. Abre RUMU y elige allí el archivo. | RUMUに渡せませんでした。RUMUを開いて、そこでファイルを選んでください。 |
| `native.share.done` | Done | Listo | 完了 |
| `native.camera` | Only if you choose to take a photo: RUMU shows it to you first, and sends it only if you agree. | Solo si eliges hacer una foto: RUMU te la enseña primero y la envía solo si aceptas. | 写真を撮ることを選んだときだけ使います。先に画面で確認し、同意した場合だけ送信します。 |
| `native.inbox.file` | You shared a file with RUMU. | Has compartido un archivo con RUMU. | RUMUにファイルが共有されました。 |
| `native.inbox.image` | You shared a picture with RUMU. | Has compartido una imagen con RUMU. | RUMUに画像が共有されました。 |
| `native.inbox.text` | You shared a text with RUMU. | Has compartido un texto con RUMU. | RUMUにテキストが共有されました。 |
| `native.inbox.open` | Open it | Abrir | 開く |
| `native.inbox.discard` | Throw it away | Descartar | 破棄する |
| `guide.share` | In the iPhone app there is a shorter way: when the list of apps appears, choose RUMU, then open it. | En la app para iPhone hay un camino más corto: cuando salga la lista de apps, elige RUMU y luego ábrela. | iPhoneアプリならもっと簡単です。アプリの一覧が出たらRUMUを選び、そのあとRUMUを開いてください。 |

### 11.2 Backups and a new phone

| Key | English | Español | 日本語 |
| --- | --- | --- | --- |
| `native.backup` | Not included in phone backups. To move to a new phone, save a copy first. | No se incluye en las copias de seguridad del teléfono. Para pasar a otro, guarda antes una copia. | スマホのバックアップには含まれません。機種変更の前に、コピーを保存してください。 |
