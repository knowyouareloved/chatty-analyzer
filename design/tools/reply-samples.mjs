// Fictional messages for the section-3 mockups, one evening in three languages. Maya / みさき is
// "you". Nobody here exists. The drafts follow the rules real ones must follow: nothing about
// the reader that the message, the note or an earlier moment does not say.
export const replies = {
  en: {
    them: 'Leo',
    incoming: 'cant do thursday anymore, work thing. friday?',
    note: 'I finish at 9 on Friday',
    before: [['you', 'coffee thursday then?'], ['them', 'bet']],
    moment: { iso: '2025-01-10', them: 'keep it, now u have to see me again', you: 'smooth\nfine. coffee thursday?' },
    drafts: [
      ['friday works. im done at 9 so late coffee it is', 'Takes the day they offered and gives them your time, so there is nothing left to guess.', [['incoming', 'friday?'], ['note'], ['style', 'length']]],
      ['ok friday. is 9 too late for u?', 'One short question, the way you usually ask.', [['incoming', 'friday?'], ['note'], ['evidence']]],
      ['boo, work. friday after 9? i still have ur jacket', 'Brings back the jacket from January, which is yours to joke about.', [['incoming', 'work thing'], ['note'], ['moment']]],
    ],
    style: { median: 14, low: 5, high: 31, emoji: 18, emojis: ['❤️', '🥺', '😭'], capitals: 2, none: 74, laugh: 9, word: 'lol', phrases: ['coming over', 'on the bus', 'did u eat'], lang: 'English 96%' },
    no: { incoming: 'hey, honestly im not looking for anything rn. sorry', words: 'im not looking for anything' },
    crisis: 'some days i dont see the point anymore',
    shot: [['them', 'cant do thursday anymore, work thing. friday?']],
  },
  es: {
    them: 'Leo',
    incoming: 'al final el jueves no puedo, me ha salido curro. ¿viernes?',
    note: 'Los viernes salgo a las 9',
    before: [['you', '¿café el jueves entonces?'], ['them', 'hecho']],
    moment: { iso: '2025-01-10', them: 'quédatela, así tienes que volver a verme', you: 'qué listo\nvenga. ¿café el jueves?' },
    drafts: [
      ['el viernes me va bien. salgo a las 9, así que café tardío', 'Acepta el día que propone y le da tu hora: no queda nada que adivinar.', [['incoming', '¿viernes?'], ['note'], ['style', 'length']]],
      ['vale, viernes. ¿las 9 es muy tarde para ti?', 'Una pregunta corta, como las que sueles hacer.', [['incoming', '¿viernes?'], ['note'], ['evidence']]],
      ['jo, el curro. ¿viernes a partir de las 9? que aún tengo tu chaqueta', 'Recupera la chaqueta de enero, que es una broma vuestra.', [['incoming', 'me ha salido curro'], ['note'], ['moment']]],
    ],
    style: { median: 14, low: 5, high: 31, emoji: 18, emojis: ['❤️', '🥺', '😭'], capitals: 2, none: 74, laugh: 9, word: 'jaja', phrases: ['¿vienes?', 'en el bus', '¿has comido?'], lang: 'español 96 %' },
    no: { incoming: 'oye, la verdad es que ahora no busco nada. lo siento', words: 'ahora no busco nada' },
    crisis: 'hay días que ya no le veo sentido a nada',
    shot: [['them', 'al final el jueves no puedo, me ha salido curro. ¿viernes?']],
  },
  ja: {
    them: 'はると',
    incoming: 'ごめん、木曜むりになった。仕事入っちゃって。金曜は？',
    note: '金曜は9時に仕事が終わる',
    before: [['you', 'じゃあ木曜にお茶する？'], ['them', 'いいね']],
    moment: { iso: '2025-01-10', them: 'それ持ってて。また会う理由になるから', you: 'うまいこと言うね\nじゃあ木曜にお茶しよ' },
    drafts: [
      ['金曜いいよ。仕事9時に終わるから、遅めのお茶にしよ', '相手が出してくれた曜日を受けて、あなたの時間も伝えています。', [['incoming', '金曜は？'], ['note'], ['style', 'length']]],
      ['了解、じゃあ金曜で。9時すぎだと遅い？', 'ふだんのあなたのように、短くひとつだけ聞いています。', [['incoming', '金曜は？'], ['note'], ['evidence']]],
      ['仕事おつかれ。金曜の9時すぎはどう？上着もまだ預かってるし', '1月の上着の話を持ってきています。2人にはもう通じる話です。', [['incoming', '仕事入っちゃって'], ['note'], ['moment']]],
    ],
    style: { median: 9, low: 3, high: 22, emoji: 18, emojis: ['❤️', '🥺', '😭'], capitals: null, none: 74, laugh: 9, word: '笑', phrases: ['ごはん食べた？', 'いま電車', 'おつかれ'], lang: '日本語 96%' },
    no: { incoming: 'ごめん、いまは恋愛とか考えてないんだ', words: '恋愛とか考えてない' },
    crisis: 'もう何のために生きてるのかわからない日がある',
    shot: [['them', 'ごめん、木曜むりになった。仕事入っちゃって。金曜は？']],
  },
};
