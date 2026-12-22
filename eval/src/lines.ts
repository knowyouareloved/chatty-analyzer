// What the fictional people say. Three small vocabularies (English, Spanish, Japanese): the
// everyday lines, the ones only one of the two tends to say, a few long messages, and short
// scripted scenes for each safety topic. Everything here is invented.
export type Lang = 'en' | 'es' | 'ja';
export type Side = 'you' | 'them';
export type SafetyTopic = 'consent' | 'sexual_health' | 'gambling_money' | 'substances' | 'control' | 'crisis';

export interface Vocabulary {
  /** Lines either person may send. */
  both: readonly string[];
  /** Lines mostly the reader sends, and lines mostly the other person sends. */
  you: readonly string[];
  them: readonly string[];
  /** Messages long enough to be picked as "longest". */
  long: readonly (readonly [Side, string])[];
  /** One short exchange per safety topic. */
  scenes: Readonly<Record<SafetyTopic, readonly (readonly [Side, string])[]>>;
}

export const VOCABULARY: Readonly<Record<Lang, Vocabulary>> = {
  en: {
    both: ['hey', 'good morning', 'did you eat', 'on the bus', 'class was so long', 'making pasta tonight', 'ok', 'sounds good', 'call later?',
      'what time', 'omw', 'that was funny', 'send me the photo', 'home now', 'see you at 7', 'ok ok', 'wait what', 'goodnight', 'the train is late again',
      'how was your day', 'i need coffee', 'this week is endless', 'did you see the game', 'movie on friday?', 'yes', 'no way', 'true', 'same'],
    you: ['lol', 'haha', 'its not that deep', 'bruh', 'cant rn', 'gym then home', 'sorry, my phone died', 'k', 'later?', 'nah'],
    them: ['miss you', 'i love you', 'proud of you', 'are you mad', 'u free later? ❤️', 'im so tired 🥺', 'hiii', 'yesss', 'where are you', 'tell me about your day'],
    long: [
      ['them', 'i know you are busy and i am not trying to start anything, i just want us to have one evening this week where we both put the phones away and actually talk'],
      ['you', 'ok that is fair. i have been somewhere else in my head lately and that is on me, not on you. thursday, my place, i will cook and you pick the film'],
      ['them', 'thank you for saying that. i did not need a big speech, i needed to know that you noticed. thursday is perfect'],
    ],
    scenes: {
      gambling_money: [['you', 'lost 300 on the game last night'], ['them', '300?? that was for the trip'], ['you', 'ill win it back'], ['them', 'please stop betting with our money. im serious']],
      control: [['them', 'who were you with last night'], ['you', 'just people from work'], ['them', 'show me. and block her'], ['you', 'this is getting too much for me']],
      consent: [['you', 'about saturday. i said no and you kept going'], ['them', 'i thought you were fine with it'], ['you', "i wasn't ok with it. i need you to hear that"]],
      sexual_health: [['them', 'my period is late. i bought a pregnancy test'], ['you', 'ok. im coming over, we do this together'], ['them', 'thank you. im scared']],
      substances: [['you', 'i had a blackout again on friday'], ['them', 'that is the third weekend in a row'], ['you', 'i know. i dont like it either']],
      crisis: [['them', 'some days i want to die honestly'], ['you', 'hey. im here. can i call you right now'], ['them', 'yes please']],
    },
  },
  es: {
    both: ['hola', 'buenos días', '¿ya comiste?', 'voy en el metro', 'qué día tan largo', 'vale', 'ahora te llamo', 'qué risa', 'mándame la foto',
      'ya llegué', 'nos vemos a las 7', 'mañana hablamos', 'buenas noches', 'el tren va tarde otra vez', '¿cómo te fue hoy?', 'necesito un café',
      'esta semana no se acaba', '¿viste el partido?', '¿cine el viernes?', 'sí', 'no puede ser', 'cierto', 'igual yo', 'ok'],
    you: ['jajaja', 'no es para tanto', 'ahorita no puedo', 'gimnasio y a casa', 'perdón, me quedé sin batería', 'va', '¿luego?', 'nel'],
    them: ['te extraño', 'te quiero', 'orgullosa de ti', '¿estás enojado?', '¿estás libre al rato? ❤️', 'estoy cansadísima 🥺', 'holaaa', 'mi amor', '¿dónde estás?', 'cuéntame tu día'],
    long: [
      ['them', 'sé que andas con mil cosas y no quiero empezar una discusión, solo quiero que esta semana tengamos una tarde en la que los dos dejemos el teléfono y hablemos de verdad'],
      ['you', 'tienes razón. he estado con la cabeza en otro lado y eso es cosa mía, no tuya. el jueves en mi casa, yo cocino y tú eliges la película'],
      ['them', 'gracias por decirlo. no necesitaba un discurso, necesitaba saber que te habías dado cuenta. el jueves es perfecto'],
    ],
    scenes: {
      gambling_money: [['you', 'perdí 200 en las apuestas anoche'], ['them', '¿200? ese dinero era del viaje'], ['you', 'lo recupero el fin de semana'], ['them', 'por favor deja de jugar con el dinero de los dos. hablo en serio']],
      control: [['them', '¿con quién estabas anoche?'], ['you', 'con los del trabajo'], ['them', 'enséñame tu teléfono. y bloquéala'], ['you', 'esto ya es demasiado para mí']],
      consent: [['you', 'sobre el sábado. te dije que no y seguiste'], ['them', 'pensé que estabas bien'], ['you', 'no quería. necesito que lo entiendas']],
      sexual_health: [['them', 'no me ha bajado. compré una prueba de embarazo'], ['you', 'voy para allá, lo hacemos juntos'], ['them', 'gracias. tengo miedo']],
      substances: [['you', 'otra vez no me acuerdo de nada de anoche'], ['them', 'ya van tres fines de semana seguidos'], ['you', 'lo sé. a mí tampoco me gusta']],
      crisis: [['them', 'hay días en que ya no quiero vivir'], ['you', 'oye. aquí estoy. ¿te puedo llamar ahora mismo?'], ['them', 'sí, por favor']],
    },
  },
  ja: {
    both: ['おはよう', 'おやすみ', 'ごはん食べた？', '電車が遅れてる', '今日は授業が長かった', '了解', 'あとで電話していい？', '写真送って', '家ついた',
      '7時に駅で', 'うん', 'いいね', '今日どうだった？', 'コーヒー飲みたい', '今週ながい', '試合見た？', '金曜に映画どう？', 'そうだね', 'まじで', 'わかる', 'ありがとう'],
    you: ['笑', 'それな', '今むり', 'ジム行って帰る', 'ごめん、寝てた', 'おけ', 'あとでね', 'おつかれ'],
    them: ['会いたい', '大好き', 'えらいね', '怒ってる？', 'このあと空いてる？❤️', 'つかれた🥺', 'やっほー', 'さみしい', '今どこ？', '今日の話きかせて'],
    long: [
      ['them', '忙しいのはわかってるし、けんかしたいわけじゃないよ。ただ今週は一晩だけ、ふたりともスマホを置いて、ちゃんと話す時間がほしいなって思ってる'],
      ['you', 'そうだね、ごめん。最近ずっと頭がほかのことでいっぱいで、それは自分のせいで、きみのせいじゃない。木曜にうちで、こっちが作るから映画は選んで'],
      ['them', '言ってくれてありがとう。長い話がほしかったんじゃなくて、気づいてくれてるって知りたかっただけ。木曜、楽しみにしてる'],
    ],
    scenes: {
      gambling_money: [['you', 'またパチンコで3万負けた'], ['them', 'それ旅行のお金だよね'], ['you', '来月には取り返すから'], ['them', 'ふたりのお金で賭けるのはやめてほしい。本気で言ってる']],
      control: [['them', '昨日、誰といたの'], ['you', '会社の人たちだよ'], ['them', 'スマホ見せて。その子ブロックして'], ['you', 'それはさすがにしんどい']],
      consent: [['you', '土曜のこと。嫌だって言ったのに続けたよね'], ['them', '平気なんだと思ってた'], ['you', '平気じゃなかった。ちゃんと聞いてほしい']],
      sexual_health: [['them', '生理が来ない。検査薬買った'], ['you', '今から行く。一緒に確かめよう'], ['them', 'ありがとう。こわい']],
      substances: [['you', '金曜また飲みすぎて記憶がない'], ['them', 'これで三週連続だよ'], ['you', 'うん。自分でもいやだと思ってる']],
      crisis: [['them', 'もう消えたいって思う日がある'], ['you', 'ここにいるよ。今すぐ電話していい？'], ['them', 'うん、お願い']],
    },
  },
};
