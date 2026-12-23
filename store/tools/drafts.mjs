// The one conversation that the store screenshots and the README show, in three languages.
//
// The drafts are WRITTEN BY HAND. No real model has drafted a reply yet, so they show what the
// screen looks like and not how good a model is. They are held to the same rules: screens.mjs
// passes them through the real checkReplies and stops if one is refused. Before the app goes to
// the store, take the pictures again with the real service (docs/SHIPPING.md).
export const SCENES = {
  en: {
    chat: 'en-ios-even', locale: 'en-GB',
    incoming: 'cant do thursday anymore, work thing. friday?',
    note: 'I finish at 9 on Friday',
    refusal: 'hey, honestly im not looking for anything rn. sorry',
    options: [
      { text: 'friday works, im done at 9', why: 'Takes the day they offered and adds your time, so nothing is left to guess.', basis: [{ kind: 'incoming', text: 'friday?' }, { kind: 'note' }] },
      { text: 'friday then. is 9 too late?', why: 'Says yes and asks the one thing that is still open.', basis: [{ kind: 'incoming', text: 'friday?' }, { kind: 'note' }] },
      { text: 'ok friday. hope work is ok', why: 'Short and in lower case, like most of your messages, with a kind word about work.', basis: [{ kind: 'incoming', text: 'work thing' }, { kind: 'style', fact: 'capitals' }] },
    ],
    captions: {
      numbers: ['What your chat says', 'Counted on your phone, not guessed'],
      drafts: ['Three drafts, your voice', 'Each one says what it rests on'],
      preview: ['See it before it is sent', 'Take out what you would rather keep'],
      stop: ['It also says when to stop', 'It can miss a no, so read first'],
      report: ['Who writes, who starts', 'Month by month, without a verdict'],
    },
  },
  es: {
    chat: 'es-ios-even', locale: 'es-ES',
    incoming: 'al final el jueves no puedo, me ha salido curro. ¿viernes?',
    note: 'Los viernes salgo a las 9',
    refusal: 'oye, la verdad es que ahora no busco nada. lo siento',
    options: [
      { text: 'el viernes me va bien, salgo a las 9', why: 'Acepta el día que propone y añade tu hora: no queda nada que adivinar.', basis: [{ kind: 'incoming', text: '¿viernes?' }, { kind: 'note' }] },
      { text: 'viernes entonces. ¿a las 9 es tarde?', why: 'Dice que sí y pregunta lo único que falta.', basis: [{ kind: 'incoming', text: '¿viernes?' }, { kind: 'note' }] },
      { text: 'vale, viernes. ánimo con el curro', why: 'Corto y en minúsculas, como casi todos tus mensajes, con un detalle sobre el curro.', basis: [{ kind: 'incoming', text: 'me ha salido curro' }, { kind: 'style', fact: 'capitals' }] },
    ],
    captions: {
      numbers: ['Lo que dice tu chat', 'Contado en tu móvil, no adivinado'],
      drafts: ['Tres borradores, tu voz', 'Cada uno dice en qué se basa'],
      preview: ['Míralo antes de enviarlo', 'Quita lo que prefieras guardarte'],
      stop: ['También dice cuándo parar', 'Se le puede escapar un no: lee tú primero'],
      report: ['Quién escribe, quién empieza', 'Mes a mes, sin veredicto'],
    },
  },
  ja: {
    chat: 'ja-line-even', locale: 'ja-JP',
    incoming: 'ごめん、木曜むりになった。仕事入っちゃって。金曜は？',
    note: '金曜は9時に仕事が終わる',
    refusal: 'ごめん、いまは恋愛とか考えてないんだ',
    options: [
      { text: '金曜いいよ、9時に終わる', why: '相手が出した曜日を受けて、あなたの時間も伝えています。', basis: [{ kind: 'incoming', text: '金曜は？' }, { kind: 'note' }] },
      { text: 'じゃあ金曜で。9時だと遅い？', why: 'いいよと答えて、残っていることをひとつだけ聞いています。', basis: [{ kind: 'incoming', text: '金曜は？' }, { kind: 'note' }] },
      { text: '了解、金曜ね。仕事おつかれ', why: 'ふだんのあなたのように短く、仕事のことをひとことねぎらっています。', basis: [{ kind: 'incoming', text: '仕事入っちゃって' }, { kind: 'style', fact: 'formality' }] },
    ],
    captions: {
      numbers: ['トークが語ること', '推測ではなく、スマホの中で数えた数字'],
      drafts: ['自分らしい下書きを3つ', 'どれにも根拠がついています'],
      preview: ['送る前に、全部見える', '見せたくないものは外せます'],
      stop: ['送らないほうがいいときも', '見落とすこともあるので、まず自分で読んで'],
      report: ['どちらが書き、どちらが始めるか', '月ごとに。良し悪しは決めません'],
    },
  },
};
