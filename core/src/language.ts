// Which of RUMU's three languages a chat message is in, as far as it can be told, and the
// words of a message. Messages are short ("ok", "q haces", "jajaja"), so this looks at script,
// at the marks only Spanish uses and at the commonest words of texting, and says null rather
// than guess when it sees none of them.
import type { NarrativeLang } from './narrative';
import { japaneseSegments } from './ja';

const set = (words: string): ReadonlySet<string> => new Set(words.split(/\s+/).filter(Boolean));

// Words that settle it. Words both languages use ("no", "me", "a", "ok", "yes" in Spanish chats,
// "lol", "ya") are left out: they say nothing.
const EN = set(`the and of to you is in that it for with was this they have your on are from their them an as at be i i'm im i've ive i'd i'll
don't dont can't cant didn't didnt won't isn't isnt it's its that's thats what's whats you're youre ur u r we we're he she his her my mine our us
do did does done doing go going gone got get getting come coming came will would could should can not but or if so when where why who how what which
there here then than just really very too also now later today tonight tomorrow yesterday morning night day week home work school
good great nice bad sorry thanks thank please yeah yep yes nope maybe sure okay hey hi hello bye love like want need know think feel see said say tell told
make made making take took time out up down back about after before again still never always some any much many more one two bit
hope miss been had has were gonna wanna gotta kinda omg idk rn btw tbh wait well lets let's free call text sleep sleeping tired busy fun funny
eat ate food dinner lunch coffee movie car bus train happy sad mad new old next last first way only even because cuz bc tho though`);
const ES = set(`el la los las de que y en un una por con para es está esta están estoy estas estás estaba más pero como cómo se su tus tú tu del al lo le les fue son muy sus
yo mi mis nos nosotros ellos ella él eres soy somos ser hay haces hacer hago hice hizo hacemos voy vas va vamos ir ido fui vengo vienes ven viene
qué q k xq porque porq pq cuando cuándo donde dónde quien quién cual cuál cuánto si sí también tambien tampoco ahora ahorita luego después despues antes hoy mañana ayer noche noches tarde día dia días dias semana
bien mal bueno buena buenos buenas gracias porfa porfavor perdón perdon siento hola adiós adios chao vale claro oye pues nada algo todo toda todos nadie siempre nunca
quiero quieres quiere quería puedo puedes puede podemos tengo tienes tiene tenemos sé sabes sabe creo crees digo dices dijo dime cuéntame cuentame
casa trabajo clase comer comí comiste cena café película peli tren calle contigo conmigo amor guapa guapo besos beso extraño echo menos
jaja jajaja jajajaja jeje sin sobre entre hasta desde otra otro otros mucho mucha muchas muchos poco tan tanto así asi solo sólo aquí aqui ahí ahi allí allá nel órale wey güey tía tío llego llegué llegas salgo sale salir gusta gustó gustaría encanta verdad`);

const LETTER = /\p{L}/gu;
const JA_LETTER = /[\u3040-\u30ff\u3400-\u9fff\u3005\uff66-\uff9f]/g;
const OTHER_SCRIPT = /[^\p{Script=Latin}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
const WORD = /[\p{L}\p{N}]+(?:['’][\p{L}]+)*/gu;
const count = (text: string, re: RegExp): number => text.match(re)?.length ?? 0;

/** The words of a text in lower case: runs of letters and digits for alphabets with spaces,
 *  dictionary pieces for Japanese. In order, repeats kept. */
export function wordsOf(text: string): string[] {
  const lower = text.normalize('NFKC').toLowerCase().replaceAll('’', "'");
  if (count(lower, JA_LETTER) === 0) return lower.match(WORD) ?? [];
  return japaneseSegments(lower);
}

/** The language of a message with how many signs speak for it, or null when nothing says. One
 *  sign ("gracias") can be a borrowed word; two or more are a language. */
export function langSigns(text: string): { lang: NarrativeLang; signs: number } | null {
  const letters = text.match(LETTER);
  if (letters === null) return null;
  const ja = count(text, JA_LETTER);
  if (ja > 0 && ja / letters.length >= 0.3) return { lang: 'ja', signs: ja };
  if (letters.filter((c) => OTHER_SCRIPT.test(c)).length > letters.length / 2) return null;
  let es = count(text, /[ñ¿¡]/giu) * 2 + count(text, /[áéíóúü]/giu);
  let en = 0;
  for (const w of text.normalize('NFKC').toLowerCase().replaceAll('’', "'").match(WORD) ?? []) {
    if (EN.has(w)) en++;
    if (ES.has(w) || /^(?:ja){2,}j?$|^(?:je){2,}$/.test(w)) es++;
  }
  if (es === en) return null;
  return es > en ? { lang: 'es', signs: es - en } : { lang: 'en', signs: en - es };
}

/** The language of a message, or null when nothing in it says. */
export function detectLang(text: string): NarrativeLang | null {
  return langSigns(text)?.lang ?? null;
}

/** Is there anything of this language in a message, among words of another? */
export function hasSomeOf(text: string, lang: NarrativeLang): boolean {
  if (lang === 'ja') return count(text, JA_LETTER) > 0;
  const words = text.normalize('NFKC').toLowerCase().replaceAll('’', "'").match(WORD) ?? [];
  return words.some((w) => (lang === 'en' ? EN : ES).has(w)) || (lang === 'es' && /[ñ¿¡áéíóú]/iu.test(text));
}

// Common words that do not settle which of the two it is, or that are too ordinary elsewhere to
// be a sign, and still show that a sentence is no stranger.
const SHARED = 'no me a i o ok ha u lol haha he ya se si';
const FAMILIAR: Record<NarrativeLang, ReadonlySet<string>> = {
  en: set(`${SHARED} give gave let someone everyone anyone something anything nothing everything few five three four ten minute minutes hour days weeks weekend please ask asked help hear means mean
    keeps keep send sent dude person people place thing things pretty other another those these which than such own each both while until off over under near`),
  es: set(`${SHARED} mas e u ni este ese esa esos esas aquel aquella tener tenía había haber sido hecho dejan deja dejar déjame dejame parece pensar piensas pienso siento sentí senti sentir necesito necesitas
    interesa importa gustas gustan manera forma vez veces tiempo rato persona gente alguien ninguno ninguna cosa cosas nuestro nuestra vuestro usted ustedes vosotros mío mía tuyo tuya suyo cada mejor peor mismo misma dos tres cuatro cinco`),
  ja: new Set(),
};

/** How many words of a Latin-script text no list knows, when it should be in `lang`, and how many
 *  there are; numbers are not words. A long text of which nothing is known is in some other language. */
export function unknownWords(text: string, lang: NarrativeLang): { unknown: number; total: number } {
  const words = (text.normalize('NFKC').toLowerCase().replaceAll('’', "'").match(WORD) ?? []).filter((w) => !/^\p{N}/u.test(w));
  return { unknown: words.filter((w) => !EN.has(w) && !ES.has(w) && !FAMILIAR[lang].has(w)).length, total: words.length };
}
