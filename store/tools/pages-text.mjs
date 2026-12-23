// The words of the privacy policy, the terms and the support page, in three languages.
// Structure: sections of { h, body }, where a string is a paragraph and an array is a list.
// {name} {contact} {country} {site} {effective} come from store/owner.json.
// What each statement rests on is listed in store/privacy-label.md; change both together.

const privacy = {
  en: {
    title: 'Privacy policy',
    lead: 'RUMU reads your chats on your device. Some features can send something out, and only after you have seen what and agreed. There is no copy of your chats anywhere else.',
    sections: [
      { h: 'Who is responsible', body: ['{name}, {country}. Contact: {contact}.'] },
      { h: 'What stays on your device', body: ['The chats you add, the numbers counted from them, written reports, reply drafts, what you marked as like you or not, your agreements and your settings are stored in the app’s own storage on your device. There is no account and no copy on a server. RUMU has no analytics, no advertising, no tracking and no cookies.', 'In the iPhone app, something you share with RUMU from another app waits in a folder of the app, unread, until you open it or throw it away. If you do not open RUMU within a day, it is deleted the next time RUMU starts. “Delete everything” empties that folder too.'] },
      { h: 'What can leave it, and when', body: [
        'Nothing is sent on its own. Three requests exist, each started by you:',
        [
          'Written report: the language, two names (“You” and “Them” unless you choose the real ones), counts and dates from the chat, and at most 60 of its messages, all shown to you first.',
          'Reply drafts: the message you want to answer and, unless you switch them off, a short note of yours, the lines just before, how you write (counts, and a few words and short phrases you use often), counts about how the other person writes, up to three earlier moments, counts about replies, and drafts you have already seen. If there is a serious topic near the message, the name of the topic goes along and cannot be switched off. The page before sending shows all of it. You can choose to skip that page for one chat; you can still open it and take the choice back in Settings.',
          'Reading a screenshot: the one picture you chose, trimmed as you left it and without its hidden data. You agree for each picture.',
        ],
        'Phone numbers, e-mail addresses, links and account names (such as @names) in the text are replaced by marks before sending. The replacement can miss one, and names inside messages are not replaced. Nothing in a picture is covered. That is why you see everything first.',
        'Before it offers these features, the app asks the server whether they are available. That question contains nothing about you or your chats.',
      ] },
      { h: 'Where it goes', body: [
        [
          'The RUMU server, which runs at Cloudflare. It passes the request on and returns the answer. It does not store or log the text, the picture or the answer.',
          'Anthropic, the company whose AI model writes the text or reads the picture. It handles the request under its own terms for business customers and may hold it for a limited time. It may process it outside your country, including in the United States.',
          'The company that hosts the RUMU web pages, and Apple if you use the iPhone app, see the technical data that any web page or app store sees, such as a network address.',
        ],
        'Nothing is sold, and nothing goes to anybody else.',
      ] },
      { h: 'What the server counts', body: ['To limit costs and abuse, the server counts requests per network address. The address is turned into a code that changes every day and is deleted when the day ends (UTC). Its log holds one line of numbers per request: which feature, how large, how long, what it cost, whether it worked. No text and no address.'] },
      { h: 'Sensitive subjects and the other person', body: [
        'Chats can touch health, sexuality, beliefs and other sensitive matters. RUMU does not ask for them, and it sends none of it unless you have agreed to it. That agreement is also the legal basis for sending it (in the EU and the UK, Articles 6(1)(a) and 9(2)(a) of the GDPR). You can withdraw it in Settings at any time for the future.',
        'The person you write with has not agreed to anything. Please think of them before you send. If you are that person and have a question, write to {contact}. The server keeps nothing that could be looked up or deleted.',
      ] },
      { h: 'How long it is kept, and deleting it', body: ['On your device, until you delete it: one chat in Chats, reports and drafts in History, or everything in Settings. Removing the app or clearing the browser’s data for the site also removes it. In the iPhone app, chats are left out of phone backups. A copy you save from Settings is an ordinary file that you look after yourself.'] },
      { h: 'Your rights', body: ['You can see everything RUMU holds about you in the app, save a copy, and delete it, without asking anybody. In the EU, the UK, Japan and other places the law gives you further rights, such as information, correction, deletion and objection. Write to {contact}. You can also complain to your data protection authority; in Spain that is the AEPD, in Japan the Personal Information Protection Commission.'] },
      { h: 'Age', body: ['RUMU is for people aged 18 and over. It gives no help with flirting or dating when something suggests that either person is under 18.'] },
      { h: 'Changes', body: ['If something changes in what is sent or to whom, this page changes and the app asks for your agreement again. In force since {effective}.'] },
    ],
  },
  es: {
    title: 'Política de privacidad',
    lead: 'RUMU lee tus chats en tu dispositivo. Hay funciones que pueden enviar algo fuera, y solo después de que lo hayas visto y aceptado. No hay ninguna copia de tus chats en otro sitio.',
    sections: [
      { h: 'Quién es responsable', body: ['{name}, {country}. Contacto: {contact}.'] },
      { h: 'Lo que se queda en tu dispositivo', body: ['Los chats que añades, los números que salen de ellos, los informes escritos, los borradores de respuesta, lo que has marcado como tuyo o no, tus permisos y tus ajustes se guardan en el espacio propio de la app, en tu dispositivo. No hay cuenta ni copia en un servidor. RUMU no tiene analíticas, publicidad, rastreo ni cookies.', 'En la app para iPhone, lo que compartes con RUMU desde otra app espera en una carpeta de la app, sin leer, hasta que lo abres o lo descartas. Si no abres RUMU en un día, se borra la próxima vez que se inicia. «Borrar todo» también vacía esa carpeta.'] },
      { h: 'Lo que puede salir, y cuándo', body: [
        'Nada se envía por su cuenta. Existen tres peticiones, y las tres las empiezas tú:',
        [
          'Informe escrito: el idioma, dos nombres («You» y «Them», salvo que elijas los reales), recuentos y fechas del chat y, como máximo, 60 de sus mensajes. Lo ves todo antes.',
          'Borradores de respuesta: el mensaje al que quieres responder y, si no lo quitas, una nota corta tuya, lo que había justo antes, cómo escribes (recuentos y algunas palabras y frases cortas que usas a menudo), recuentos sobre cómo escribe la otra persona, hasta tres momentos anteriores, recuentos sobre las respuestas y los borradores que ya has visto. Si hay un tema serio cerca del mensaje, se envía también el nombre del tema, y eso no se puede quitar. La página previa al envío lo enseña todo. Puedes elegir saltarte esa página en un chat; siempre puedes abrirla y cambiar de idea en Ajustes.',
          'Leer una captura: la imagen que has elegido, recortada como la has dejado y sin sus datos ocultos. Das tu permiso para cada imagen.',
        ],
        'Los teléfonos, correos, enlaces y nombres de cuenta (como los @nombres) del texto se sustituyen por marcas antes de enviar. Puede escaparse alguno, y los nombres escritos dentro de los mensajes no se sustituyen. En una imagen no se tapa nada. Por eso lo ves todo antes.',
        'Antes de ofrecerte estas funciones, la app pregunta al servidor si están disponibles. Esa pregunta no contiene nada sobre ti ni sobre tus chats.',
      ] },
      { h: 'Adónde va', body: [
        [
          'Al servidor de RUMU, que funciona en Cloudflare. Pasa la petición y devuelve la respuesta. No guarda ni registra el texto, la imagen ni la respuesta.',
          'A Anthropic, la empresa cuyo modelo de IA escribe el texto o lee la imagen. Trata la petición según sus condiciones para empresas y puede conservarla durante un tiempo limitado. Puede tratarla fuera de tu país, también en Estados Unidos.',
          'La empresa que aloja las páginas de RUMU, y Apple si usas la app para iPhone, ven los datos técnicos que ve cualquier página o tienda, como la dirección de red.',
        ],
        'No se vende nada, y nada va a nadie más.',
      ] },
      { h: 'Lo que cuenta el servidor', body: ['Para limitar el gasto y los abusos, el servidor cuenta las peticiones por dirección de red. La dirección se convierte en un código que cambia cada día y se borra al terminar el día (UTC). El registro guarda una línea de números por petición: qué función, qué tamaño, cuánto tardó, cuánto costó y si funcionó. Ni texto ni dirección.'] },
      { h: 'Temas delicados y la otra persona', body: [
        'Un chat puede tocar la salud, la sexualidad, las creencias y otros temas delicados. RUMU no los pide, y no envía nada de eso si no lo has aceptado. Ese permiso es también la base legal del envío (en la UE y el Reino Unido, artículos 6.1.a y 9.2.a del RGPD). Puedes retirarlo en Ajustes cuando quieras, para lo que venga después.',
        'La persona con la que hablas no ha aceptado nada. Piensa en ella antes de enviar. Si eres esa persona y tienes una pregunta, escribe a {contact}. El servidor no guarda nada que se pueda buscar o borrar.',
      ] },
      { h: 'Cuánto tiempo se guarda y cómo se borra', body: ['En tu dispositivo, hasta que lo borres: un chat en Chats, los informes y borradores en el Historial, o todo en Ajustes. También se borra al quitar la app o al eliminar los datos del sitio en el navegador. En la app para iPhone, los chats no entran en las copias de seguridad del teléfono. Una copia que guardes desde Ajustes es un archivo normal del que te ocupas tú.'] },
      { h: 'Tus derechos', body: ['En la app puedes ver todo lo que RUMU tiene sobre ti, guardar una copia y borrarlo, sin pedírselo a nadie. En la UE, el Reino Unido, Japón y otros lugares, la ley te da más derechos, como los de información, rectificación, supresión y oposición. Escribe a {contact}. También puedes reclamar ante tu autoridad de protección de datos; en España es la AEPD y en Japón, la Comisión de Protección de la Información Personal.'] },
      { h: 'Edad', body: ['RUMU es para personas de 18 años o más. No ayuda a ligar ni con citas cuando algo sugiere que una de las dos personas tiene menos de 18.'] },
      { h: 'Cambios', body: ['Si cambia lo que se envía o a quién, cambia esta página y la app vuelve a pedirte permiso. En vigor desde {effective}.'] },
    ],
  },
  ja: {
    title: 'プライバシーポリシー',
    lead: 'RUMUは、トークをあなたの端末の中で読みとります。外に送ることのある機能もありますが、送るのは、あなたが内容を見て同意したあとだけです。トークのコピーが、ほかの場所に置かれることはありません。',
    sections: [
      { h: '運営者', body: ['{name}（{country}）。連絡先：{contact}'] },
      { h: '端末に残るもの', body: ['追加したトーク、その集計結果、文章のレポート、返信の下書き、「自分らしい」かどうかの記録、同意の記録、設定は、端末の中のアプリ専用の領域に保存されます。アカウントはなく、サーバーにコピーもありません。アクセス解析、広告、追跡、Cookieは使っていません。', 'iPhoneアプリでは、ほかのアプリからRUMUに共有したものは、開くか破棄するまで、読みとらないままアプリのフォルダーで待ちます。1日以内にRUMUを開かなかったときは、次にRUMUが起動したときに削除されます。「すべて削除」を選ぶと、このフォルダーも空になります。'] },
      { h: '外に送ることがあるもの', body: [
        '自動で送るものはありません。次の3つだけが、あなたの操作で送られます。',
        [
          '文章のレポート：言語、2つの名前（実名を選ばないかぎり「You」と「Them」）、トークの件数と日付、最大60件のメッセージ。すべて送る前に表示します。',
          '返信の下書き：返信したいメッセージと、外さないかぎり、あなたの短いメモ、直前のやりとり、あなたの書き方（集計と、よく使う言葉や短い言い回し）、相手の書き方の集計、以前の場面（最大3つ）、返信についての集計、すでに見た下書き。メッセージの近くに深刻な話題があるときは、その話題の名前も送り、これは外せません。送る前のページですべて確認できます。トークごとに、このページを省略することもできます。その場合もページはいつでも開くことができ、設定から元に戻せます。',
          'スクリーンショットの読みとり：選んだ画像1枚。切りとったあとの状態で、隠れた情報を取り除いて送ります。画像ごとに同意が必要です。',
        ],
        '文章の中の電話番号、メールアドレス、リンク、アカウント名（@で始まる名前など）は、送る前に記号に置きかえます。見落とすことがあり、メッセージの中に書かれた名前は置きかえません。画像の中は何も隠しません。だから、送る前にすべてを表示しています。',
        'これらの機能を表示する前に、アプリは利用できるかどうかをサーバーに確認します。この確認には、あなたやトークの情報は含まれません。',
      ] },
      { h: '送り先', body: [
        [
          'RUMUのサーバー（Cloudflare上で動いています）。受けとった内容を次に渡し、答えを返します。文章、画像、答えは、保存も記録もしません。',
          'Anthropic（文章を書いたり画像を読みとったりするAIモデルの提供会社）。同社の事業者向け規約にもとづいて扱われ、一定期間保存されることがあります。アメリカなど、お住まいの国の外で処理されることがあります。',
          'RUMUのページを配信している会社と、iPhoneアプリの場合はApple。IPアドレスなど、どのサイトやストアでも伝わる技術的な情報を受けとります。',
        ],
        '情報の販売はしません。ほかのだれにも渡しません。',
      ] },
      { h: 'サーバーが数えるもの', body: ['費用と不正利用をおさえるため、サーバーはIPアドレスごとに回数を数えます。アドレスは毎日変わる符号に変換され、その日（UTC）が終わると削除されます。記録に残るのは、1回につき1行の数字だけです（機能、サイズ、時間、費用、成否）。文章もアドレスも残りません。'] },
      { h: '扱いに注意が必要な内容と、相手の人', body: [
        'トークには、健康、性、信条など、特に注意が必要な内容が含まれることがあります。RUMUがそれをたずねることはなく、あなたが内容を見て同意しないかぎり、送ることもありません。この同意は、送ることの法的な根拠でもあります（EUと英国では、GDPR第6条1項(a)および第9条2項(a)）。同意は設定からいつでも取り消せます。取り消したあとは送りません。',
        'やりとりの相手は、何にも同意していません。送る前に、相手のことを考えてください。あなたがその相手で、質問がある場合は、{contact}までご連絡ください。サーバーには、調べたり削除したりできる情報は残っていません。',
      ] },
      { h: '保存期間と削除', body: ['端末の中に、あなたが削除するまで残ります。トークは「トーク」から、レポートと下書きは「履歴」から、すべてまとめては「設定」から削除できます。アプリを削除するか、ブラウザでこのサイトのデータを消した場合も、なくなります。iPhoneアプリでは、トークはスマホのバックアップに含まれません。設定から保存したコピーは通常のファイルなので、ご自身で管理してください。'] },
      { h: 'あなたの権利', body: ['RUMUが持っているあなたの情報は、アプリの中ですべて確認でき、コピーの保存も削除も、だれにも頼まずにできます。日本、EU、英国などでは、開示、訂正、削除、利用停止などの権利が法律で認められています。{contact}までご連絡ください。監督機関に申し立てることもできます。日本では個人情報保護委員会、スペインではAEPDです。'] },
      { h: '年齢', body: ['RUMUは18歳以上の方向けです。どちらかが18歳未満だと思わせる内容があるときは、恋愛に関する手助けをしません。'] },
      { h: '変更', body: ['送る内容や送り先が変わるときは、このページを改め、アプリでもう一度同意をお願いします。施行日：{effective}'] },
    ],
  },
};

const terms = {
  en: {
    title: 'Terms of use',
    lead: 'Short, and meant to be read. If you use RUMU, these apply.',
    sections: [
      { h: 'Who offers RUMU', body: ['{name}, {country}. Contact: {contact}. RUMU is free of charge.'] },
      { h: 'Who may use it', body: ['People aged 18 and over.'] },
      { h: 'What it is', body: ['RUMU counts what is in a chat you add, and can ask an AI to write a report or draft replies. Numbers are counted from the file and can be wrong if the file is incomplete. Text written by an AI can be wrong even when its numbers have been checked. The safety card and the stop coach match words: they miss things, and sometimes react to nothing.', 'RUMU is not therapy, medical or legal advice, and it cannot help in an emergency. If someone is in danger, call your local emergency number.'] },
      { h: 'What we ask of you', body: [
        [
          'Add only chats you took part in.',
          'Remember that the other person has not agreed. If they would mind, do not send their words to the writing service.',
          'Do not use RUMU to pressure, deceive, threaten, stalk or harass anyone, to pretend to be somebody else, or in any contact with a minor that is romantic or sexual.',
          'Do not attack the service or go around its limits.',
        ],
      ] },
      { h: 'Your drafts', body: ['Your chats remain yours. The drafts and reports are yours to use, change or ignore. You decide what you send, and you are responsible for it.'] },
      { h: 'Availability', body: ['The parts that use the writing service have daily limits, may be unavailable, and may end. The parts that work on your device keep working without it.'] },
      { h: 'Liability', body: ['RUMU is offered as it is. We answer without limit for intent and gross negligence, for harm to life, body or health, and wherever the law does not allow a limit. Otherwise we do not answer for loss that comes from relying on a number, a report or a draft. Your rights as a consumer are not affected.'] },
      { h: 'The iPhone app', body: ['If you got RUMU from the App Store, Apple is not a party to these terms and does not provide support for the app. Apple’s standard licence agreement for apps applies as well.'] },
      { h: 'Changes and law', body: ['If these terms change, this page says so, with the date. The law of {country} applies; the protection your own country gives you as a consumer stays. In force since {effective}.'] },
    ],
  },
  es: {
    title: 'Condiciones de uso',
    lead: 'Son cortas y están escritas para leerse. Si usas RUMU, se aplican.',
    sections: [
      { h: 'Quién ofrece RUMU', body: ['{name}, {country}. Contacto: {contact}. RUMU es gratuito.'] },
      { h: 'Quién puede usarlo', body: ['Personas de 18 años o más.'] },
      { h: 'Qué es', body: ['RUMU cuenta lo que hay en un chat que añades, y puede pedir a una IA que escriba un informe o prepare respuestas. Los números salen del archivo y pueden ser incorrectos si está incompleto. Un texto escrito por una IA puede equivocarse aunque sus números estén comprobados. La tarjeta de seguridad y los avisos para parar comparan palabras: se les escapan cosas y a veces reaccionan sin motivo.', 'RUMU no es terapia ni consejo médico o legal, y no puede ayudar en una emergencia. Si alguien está en peligro, llama al número de emergencias de tu zona.'] },
      { h: 'Lo que te pedimos', body: [
        [
          'Añade solo chats en los que hayas participado.',
          'Recuerda que la otra persona no ha dado su permiso. Si le molestaría, no envíes sus palabras al servicio que escribe.',
          'No uses RUMU para presionar, engañar, amenazar, vigilar o acosar a nadie, para hacerte pasar por otra persona ni para ningún contacto romántico o sexual con menores.',
          'No ataques el servicio ni te saltes sus límites.',
        ],
      ] },
      { h: 'Tus borradores', body: ['Tus chats siguen siendo tuyos. Los borradores y los informes son tuyos para usarlos, cambiarlos o ignorarlos. Tú decides qué envías y respondes de ello.'] },
      { h: 'Disponibilidad', body: ['Las partes que usan el servicio que escribe tienen límites diarios, pueden no estar disponibles y pueden terminar. Las que funcionan en tu dispositivo siguen funcionando sin él.'] },
      { h: 'Responsabilidad', body: ['RUMU se ofrece tal como es. Respondemos sin límite por dolo y negligencia grave, por daños a la vida, el cuerpo o la salud, y siempre que la ley no permita limitarlo. En lo demás, no respondemos de las pérdidas que vengan de confiar en un número, un informe o un borrador. Tus derechos como consumidor o consumidora no cambian.'] },
      { h: 'La app para iPhone', body: ['Si has conseguido RUMU en el App Store, Apple no es parte de estas condiciones ni da soporte para la app. También se aplica el contrato de licencia estándar de Apple para apps.'] },
      { h: 'Cambios y ley aplicable', body: ['Si estas condiciones cambian, esta página lo dice, con la fecha. Se aplica la ley de {country}; la protección que te da tu propio país como consumidor o consumidora se mantiene. En vigor desde {effective}.'] },
    ],
  },
  ja: {
    title: '利用規約',
    lead: '短く、読めるように書きました。RUMUを使う場合に適用されます。',
    sections: [
      { h: '提供者', body: ['{name}（{country}）。連絡先：{contact}。RUMUは無料です。'] },
      { h: '利用できる方', body: ['18歳以上の方。'] },
      { h: 'RUMUについて', body: ['RUMUは、追加したトークの内容を数えます。また、AIにレポートや返信の下書きを書かせることができます。数字はファイルから数えたもので、ファイルが不完全だと正しくないことがあります。AIの文章は、数字を確認していても、まちがっていることがあります。安全に関するカードと、返信を止める案内は、言葉の一致で動いています。見落としも、必要のない反応もあります。', 'RUMUは、カウンセリングや、医療・法律の助言ではありません。緊急のときには役に立ちません。危険な状況なら、緊急通報の番号に電話してください。'] },
      { h: 'お願い', body: [
        [
          '追加するのは、自分が参加したトークだけにしてください。',
          '相手は同意していません。嫌がるかもしれないときは、相手の言葉を文章作成サービスに送らないでください。',
          '人に圧力をかける、だます、脅す、つきまとう、嫌がらせをする、他人になりすます、未成年者と恋愛や性的なやりとりをする、といった目的で使わないでください。',
          'サービスを攻撃したり、利用上限を回避したりしないでください。',
        ],
      ] },
      { h: '下書きについて', body: ['トークはあなたのものです。下書きとレポートは、自由に使い、直し、無視してかまいません。何を送るかはあなたが決め、その責任もあなたにあります。'] },
      { h: '提供の範囲', body: ['文章作成サービスを使う機能には1日の上限があり、使えないことや、終了することがあります。端末の中で動く機能は、それがなくても使えます。'] },
      { h: '責任', body: ['RUMUは現状のまま提供します。故意または重大な過失による場合、生命・身体・健康への損害、そのほか法律で制限できない場合の責任は制限しません。それ以外について、数字、レポート、下書きを信頼したことで生じた損失の責任は負いません。消費者としての権利は変わりません。'] },
      { h: 'iPhoneアプリ', body: ['App Storeで入手した場合、Appleはこの規約の当事者ではなく、アプリのサポートも行いません。Appleの標準使用許諾契約もあわせて適用されます。'] },
      { h: '変更と準拠法', body: ['変更したときは、このページに日付とともに記載します。準拠法は{country}の法律です。お住まいの国の消費者保護はそのまま適用されます。施行日：{effective}'] },
    ],
  },
};

const support = {
  en: {
    title: 'Help and contact',
    lead: 'The questions that come up first. If yours is not here, write to {contact}.',
    sections: [
      { h: 'If this is urgent', body: ['RUMU cannot help in an emergency and nobody reads messages here around the clock. If someone is in danger, call your local emergency number. If you are thinking about hurting yourself, talk to someone today: a person you trust or a crisis line where you live.'] },
      { h: 'My file cannot be read', body: ['Export the chat again without media and choose the new file as it is, without opening or renaming it. RUMU reads chats between two people from WhatsApp, LINE, Instagram (JSON) and Telegram (JSON). Group chats do not work. If it still fails, write to us and say which app, which phone and which language it is set to. Please do not send us the chat.'] },
      { h: 'A number looks wrong', body: ['Check two things first. Which person is “you”: the overview says it, and you can change it there. And the dates: if days and months are mixed up, delete the chat, add it again and answer the question about dates. An export can also be incomplete. If it is still wrong, tell us which number, and what you count.'] },
      { h: 'Why are there no drafts?', body: ['Either the app is offline, today’s limit has been reached, or the stop coach thinks that a reply would not be right. In that case it says why. It cannot be switched off, and it can be wrong: if it misread something, tell us the words, without names.'] },
      { h: 'What does RUMU send?', body: ['Only what you agreed to: the page before sending shows it, and the privacy policy lists it.'] },
      { h: 'I have a new phone', body: ['Chats stay on the old one, because they are not part of the phone’s backup. On the old phone, open Settings and save a copy of your data; on the new one, choose that file under Add a chat. RUMU then asks for your agreement again before it sends anything.'] },
      { h: 'How do I delete everything?', body: ['Settings, Delete everything. Nothing remains on a server, because nothing was kept there.'] },
      { h: 'Contact', body: ['{contact}. RUMU is made by one person, so an answer can take a few days.'] },
    ],
  },
  es: {
    title: 'Ayuda y contacto',
    lead: 'Las preguntas que salen primero. Si la tuya no está, escribe a {contact}.',
    sections: [
      { h: 'Si es urgente', body: ['RUMU no puede ayudar en una emergencia y aquí nadie lee mensajes a todas horas. Si alguien está en peligro, llama al número de emergencias de tu zona. Si piensas en hacerte daño, habla con alguien hoy: una persona de confianza o una línea de ayuda de donde vives.'] },
      { h: 'No se puede leer mi archivo', body: ['Exporta el chat otra vez sin archivos multimedia y elige el archivo nuevo tal cual, sin abrirlo ni cambiarle el nombre. RUMU lee chats entre dos personas de WhatsApp, LINE, Instagram (JSON) y Telegram (JSON). Los chats de grupo no funcionan. Si sigue fallando, escríbenos y dinos qué app, qué móvil y en qué idioma está. No nos mandes el chat, por favor.'] },
      { h: 'Un número parece incorrecto', body: ['Comprueba antes dos cosas. Quién eres tú en el chat: lo dice el resumen, y allí puedes cambiarlo. Y las fechas: si los días y los meses están cambiados, borra el chat, añádelo otra vez y responde a la pregunta sobre las fechas. Una exportación también puede estar incompleta. Si sigue mal, dinos qué número es y cuánto cuentas tú.'] },
      { h: '¿Por qué no hay borradores?', body: ['O la app no tiene conexión, o se ha alcanzado el límite de hoy, o RUMU cree que no conviene responder. En ese caso dice por qué. Ese aviso no se puede desactivar y puede equivocarse: si ha leído algo mal, dinos las palabras, sin nombres.'] },
      { h: '¿Qué envía RUMU?', body: ['Solo lo que has aceptado: la página previa al envío lo enseña y la política de privacidad lo detalla.'] },
      { h: 'Tengo un teléfono nuevo', body: ['Los chats se quedan en el antiguo, porque no entran en la copia de seguridad del teléfono. En el antiguo, abre Ajustes y guarda una copia de tus datos; en el nuevo, elige ese archivo en Añadir un chat. Después, RUMU vuelve a pedirte permiso antes de enviar nada.'] },
      { h: '¿Cómo lo borro todo?', body: ['Ajustes, Borrar todo. No queda nada en ningún servidor, porque allí no se guardó nada.'] },
      { h: 'Contacto', body: ['{contact}. RUMU lo hace una sola persona, así que la respuesta puede tardar unos días.'] },
    ],
  },
  ja: {
    title: 'ヘルプ・お問い合わせ',
    lead: 'よくある質問です。ここにない場合は、{contact}までご連絡ください。',
    sections: [
      { h: '緊急のとき', body: ['RUMUは緊急のときには役に立ちません。お問い合わせを24時間確認しているわけでもありません。危険な状況なら、緊急通報の番号に電話してください。自分を傷つけたい気持ちがあるなら、今日のうちに、信頼できる人か相談窓口に話してみてください。'] },
      { h: 'ファイルを読み込めない', body: ['メディアなしでトークを書き出し直して、新しいファイルを開かず、名前も変えずに選んでください。対応しているのは、WhatsApp、LINE、Instagram（JSON）、Telegram（JSON）の2人のトークです。グループトークには対応していません。それでも読み込めないときは、アプリ、スマホの機種、言語設定をお知らせください。トークそのものは送らないでください。'] },
      { h: '数字がおかしい', body: ['まず、2つのことを確かめてください。1つは「あなた」がどちらか。「まとめ」に出ていて、そこで変更できます。もう1つは日付です。月と日が入れかわっているときは、トークを削除してもう一度追加し、日付の質問に答えてください。書き出したファイルが不完全なこともあります。それでもちがうときは、どの数字か、ご自身で数えるといくつかをお知らせください。'] },
      { h: '下書きが出ない', body: ['オフラインか、今日の上限に達したか、返信を控えたほうがよいとRUMUが判断したかのどれかです。最後の場合は理由を表示します。この案内はオフにできませんが、まちがえることもあります。読みまちがいがあれば、名前を除いた言葉だけをお知らせください。'] },
      { h: 'RUMUは何を送りますか？', body: ['あなたが同意したものだけです。送る前のページで確認できます。詳しくはプライバシーポリシーをご覧ください。'] },
      { h: '機種変更をした', body: ['トークはスマホのバックアップに含まれないため、前のスマホに残ります。前のスマホの「設定」でデータのコピーを保存し、新しいスマホの「トークを追加」でそのファイルを選んでください。何かを送る前には、もう一度同意を確認します。'] },
      { h: 'すべて削除するには', body: ['「設定」→「すべて削除」です。サーバーには何も保存していないため、残るものはありません。'] },
      { h: 'お問い合わせ', body: ['{contact}。RUMUは1人で作っているため、お返事に数日かかることがあります。'] },
    ],
  },
};

export const pages = { privacy, terms, support };

export const chrome = {
  en: { draft: 'Draft for the owner to have reviewed by a lawyer. It is not legal advice, and it is not in force.', missing: { name: 'name of the owner, to be filled in', contact: 'contact address, to be filled in', country: 'country, to be filled in', site: 'web address, to be filled in', effective: 'date, to be filled in' }, back: 'Back to RUMU', others: 'Also', langs: 'Language' },
  es: { draft: 'Borrador para que lo revise un profesional del derecho. No es asesoramiento legal y no está en vigor.', missing: { name: 'nombre del titular, por completar', contact: 'dirección de contacto, por completar', country: 'país, por completar', site: 'dirección web, por completar', effective: 'fecha, por completar' }, back: 'Volver a RUMU', others: 'También', langs: 'Idioma' },
  ja: { draft: '公開前に専門家の確認を受けるための下書きです。法的な助言ではなく、まだ効力はありません。', missing: { name: '運営者名（未記入）', contact: '連絡先（未記入）', country: '国名（未記入）', site: 'サイトのアドレス（未記入）', effective: '日付（未記入）' }, back: 'RUMUに戻る', others: 'ほかのページ', langs: '言語' },
};
