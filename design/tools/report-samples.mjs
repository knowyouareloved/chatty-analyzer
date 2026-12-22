// Fictional messages and one fictional written report for the section-2 mockups. The numbers are
// the sample chat's (reference/examples/sample_stats.json) with Maya / みさき as "you".
// The report is written the way the narrator must write: every number in it is one of its claims.
export const samples = {
  en: {
    you: 'You', them: 'Leo',
    longest: {
      you: [['2025-04-03', 'you laughed when i told you i felt left out with your friends and it really hurt me. i’m not asking you to fix everything, i just want you to take me seriously when i say something matters to me'], ['2026-01-18', 'you barely text, you barely ask about my day. i’m not trying to start a fight, i just miss when you were curious about me. i need to know if you still want this, because i do']],
      them: [['2026-02-27', 'i love you too. proud of you for the interview today'], ['2025-01-10', 'keep it, now u have to see me again']],
    },
    words: { you: ['making', 'pasta', 'class', 'long', 'bus'], them: ['lmk', 'cant', 'sounds', 'good', 'omw'] },
    excerpts: [
      ['them', '2025-11-22T14:31', 'lost 400 on the match lol', 'safety'],
      ['you', '2025-11-22T14:38', 'can you send me the rent part before you bet anything else. im serious', 'safety'],
      ['you', '2025-04-03T16:11', 'you laughed when i told you i felt left out with your friends and it really hurt me. i’m not asking you to fix everything, i just want you to take me seriously when i say something matters to me', 'long'],
      ['them', '2025-06-19T22:04', 'new number btw its [phone]. photos from the lake are here [link]', 'pivot'],
      ['them', '2026-02-27T17:32', 'i love you too. proud of you for the interview today', 'recent'],
    ],
    headline: 'You write more. Leo answers faster.',
    sections: [
      ['safety', 'Money and betting came up in the same conversation in November. You asked for the rent before another bet, and you said you were serious. That deserves a calm talk of its own, away from any match.', [['q', 0], ['q', 1]]],
      ['summary', 'This chat rarely goes quiet. There are messages on 411 days, and the longest silence lasted 5.', [['days', 411], ['silence', 5]]],
      ['balance', 'You wrote 6,695 text messages and Leo wrote 4,696. You also start more: 239 conversations against 172.', [['text.a', 6695], ['text.b', 4696], ['starts.a', 239], ['starts.b', 172]]],
      ['turning_points', 'June is where it tilts. You sent 695 messages that month and Leo sent 391, after a spring of nearly even months.', [['june.a', 695], ['june.b', 391]]],
      ['closing', 'A chat shows habits, not intentions. If one of these surprised you, asking about it will tell you more than another count.', []],
    ],
  },
  es: {
    you: 'Tú', them: 'Leo',
    longest: {
      you: [['2025-04-03', 'te reíste cuando te dije que me sentí fuera de lugar con tus amigos y me dolió mucho. no te pido que lo arregles todo, solo que me tomes en serio cuando te digo que algo me importa'], ['2026-01-18', 'casi no escribes, casi no me preguntas qué tal el día. no quiero discutir, es que echo de menos cuando tenías curiosidad por mí. necesito saber si quieres seguir']],
      them: [['2026-02-27', 'yo también te quiero. qué orgullo lo de la entrevista'], ['2025-01-10', 'quédatela, así tienes que volver a verme']],
    },
    words: { you: ['pasta', 'clase', 'largo', 'bus', 'biblioteca'], them: ['avisa', 'gym', 'suena', 'vale', 'voy'] },
    excerpts: [
      ['them', '2025-11-22T14:31', 'he perdido 400 en el partido jaja', 'safety'],
      ['you', '2025-11-22T14:38', 'me pasas lo del alquiler antes de apostar nada más. te lo digo en serio', 'safety'],
      ['you', '2025-04-03T16:11', 'te reíste cuando te dije que me sentí fuera de lugar con tus amigos y me dolió mucho. no te pido que lo arregles todo, solo que me tomes en serio cuando te digo que algo me importa', 'long'],
      ['them', '2025-06-19T22:04', 'número nuevo por cierto, es el [phone]. las fotos del lago están aquí [link]', 'pivot'],
      ['them', '2026-02-27T17:32', 'yo también te quiero. qué orgullo lo de la entrevista', 'recent'],
    ],
    headline: 'Tú escribes más. Leo responde antes.',
    sections: [
      ['safety', 'En noviembre, el dinero y las apuestas salieron en la misma conversación. Pediste lo del alquiler antes de otra apuesta y dijiste que iba en serio. Merece una charla tranquila, lejos de cualquier partido.', [['q', 0], ['q', 1]]],
      ['summary', 'Este chat casi nunca se queda callado. Hay mensajes en 411 días, y el silencio más largo duró 5.', [['days', 411], ['silence', 5]]],
      ['balance', 'Tú escribiste 6695 mensajes de texto y Leo, 4696. También empiezas más: 239 conversaciones frente a 172.', [['text.a', 6695], ['text.b', 4696], ['starts.a', 239], ['starts.b', 172]]],
      ['turning_points', 'En junio se inclina la balanza. Ese mes enviaste 695 mensajes y Leo, 391, después de una primavera casi igualada.', [['june.a', 695], ['june.b', 391]]],
      ['closing', 'Un chat enseña costumbres, no intenciones. Si algo de esto te ha sorprendido, preguntarlo te dirá más que otro recuento.', []],
    ],
  },
  ja: {
    you: 'あなた', them: 'はると',
    longest: {
      you: [['2025-04-03', '友だちの前で居場所がなかったって話したとき、笑われて本当につらかった。全部解決してほしいわけじゃなくて、大事な話をしてるときは、ちゃんと聞いてほしいだけなんだ'], ['2026-01-18', '最近あんまり連絡くれないし、今日どうだったかも聞いてくれないよね。けんかしたいわけじゃなくて、前みたいに気にしてくれてた頃が恋しいだけ']],
      them: [['2026-02-27', '俺も大好きだよ。今日の面接、本当によくがんばった'], ['2025-01-10', 'それ持ってて。また会う理由になるから']],
    },
    words: { you: ['授業', '図書館', '電車', '写真', '夕飯'], them: ['連絡', '映画', 'ジム', '友達', '帰宅'] },
    excerpts: [
      ['them', '2025-11-22T14:31', '試合で4万負けたわ笑', 'safety'],
      ['you', '2025-11-22T14:38', '次に賭ける前に、家賃の分を送ってくれる？本気で言ってるよ', 'safety'],
      ['you', '2025-04-03T16:11', '友だちの前で居場所がなかったって話したとき、笑われて本当につらかった。全部解決してほしいわけじゃなくて、大事な話をしてるときは、ちゃんと聞いてほしいだけなんだ', 'long'],
      ['them', '2025-06-19T22:04', '番号変わった、[phone]ね。湖の写真はここ [link]', 'pivot'],
      ['them', '2026-02-27T17:32', '俺も大好きだよ。今日の面接、本当によくがんばった', 'recent'],
    ],
    headline: 'よく書くのはあなた、返事が早いのははると',
    sections: [
      ['safety', 'お金と賭けごとの話が、同じ会話の中に出てきます。あなたは次に賭ける前に家賃の分を送ってほしいと頼み、本気だと伝えています。試合とは関係のないときに、落ち着いて話しておきたい内容です。', [['q', 0], ['q', 1]]],
      ['summary', 'やりとりがほとんど途切れないトークです。メッセージのあった日は411日、いちばん長い沈黙でも5日でした。', [['days', 411], ['silence', 5]]],
      ['balance', 'テキストメッセージは、あなたが6,695件、はるとが4,696件。会話を始めた回数も、あなたが239回、はるとが172回で、あなたのほうが多めです。', [['text.a', 6695], ['text.b', 4696], ['starts.a', 239], ['starts.b', 172]]],
      ['turning_points', '春まではほぼ半々でしたが、夏の初めに差が開きます。その月はあなたが695件、はるとが391件でした。', [['june.a', 695], ['june.b', 391]]],
      ['closing', 'トークからわかるのは習慣で、気持ちではありません。意外に思ったことがあれば、数え直すよりも、本人に聞いてみるほうが近道です。', []],
    ],
  },
};
