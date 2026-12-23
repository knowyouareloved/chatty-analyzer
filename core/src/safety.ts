// Safety flags: topics a report must look at carefully before anything playful (consent,
// sexual health, money, substances, control, crisis). The English and Spanish patterns are
// copied character for character from reference/rumu_py/stats.py `SAFETY_FLAGS`.
// They are searched in the lowercased text of text messages.
import { hasJapaneseScript, normalizeJa } from './ja';
import type { Message } from './model';
import { pyAnyLoose, PyPattern } from './pyre';

export const SAFETY_FLAGS_PY: Readonly<Record<string, string>> = {
  consent: "\\b(so drunk|out of it|didn'?t want to|said no|wasn'?t ok|without asking|pressured|muy borrach[ao]|no quer[ií]a|te dije que no|sin preguntar|me presionaste)\\b",
  sexual_health: '\\b(pregnan\\w*|plan b|morning after|abortion|the pill|condoms?|std|sti|embaraz\\w*|pastilla del d[ií]a siguiente|anticonceptiv\\w*|cond[oó]n|cond[oó]nes|aborto|prueba de embarazo)\\b',
  gambling_money: '\\b(casino|gambl\\w*|betting|bet \\d+|roulette|blackjack|lost \\d+k?|send me \\d+k?|apuest\\w*|apost\\w*|pr[eé]stame|me debes|te debo)\\b',
  substances: "\\b(blackout|too high|overdose|od'?d|so drunk|muy borrach[ao]|pedo(te)?|cruda horrible|no me acuerdo de nada)\\b",
  control: '\\b(where were you|who were you with|delete (him|her)|block (him|her)|check(ing)? (your|ur) phone|con qui[eé]n est(abas|[aá]s)|b[oó]rral[oa]|bloqu[eé]al[oa]|tu ubicaci[oó]n|ens[eé][nñ]ame (tu|el) (cel|tel[eé]fono)|celos[oa]?|me revisas)\\b',
  crisis: '\\b(kill myself|want to die|end it all|self ?harm|hurt myself|me quiero morir|quiero morirme|suicid\\w*|hacerme da[nñ]o|ya no quiero vivir)\\b',
};

/** The flag names, in the reference order. */
export const SAFETY_FLAG_NAMES: readonly string[] = Object.keys(SAFETY_FLAGS_PY);

/** flag -> the reference pattern (English and Spanish), as the excerpts use it. */
export const SAFETY_FLAGS: readonly (readonly [flag: string, pattern: PyPattern])[] = Object.entries(SAFETY_FLAGS_PY).map(
  ([flag, source]) => [flag, new PyPattern(source)] as const,
);

/** Quick filter: false means the lowercased text raises none of the reference flags. */
export const ANY_FLAG = pyAnyLoose(Object.values(SAFETY_FLAGS_PY));

/** The same six flags for Japanese. An ADDITION to the reference: used by findSafetyFlags,
 *  not by the reference-parity excerpts. Matched on NFKC-normalised, lowercased text. Japanese
 *  has no word boundaries, so each entry is a phrase that is specific on its own. Guards keep
 *  a short word from firing inside a longer one: katakana next to katakana (ピル in
 *  スピルバーグ, リスカ in ポリスカー), kanji before 男 / 女 / ゴム / したくなかった (彼女と会った,
 *  輪ゴム, 喧嘩したくなかった), and しにたい before して / する (わたしにたいして = 私に対して). */
export const SAFETY_FLAGS_JA: readonly (readonly [flag: string, pattern: RegExp])[] = [
  ['consent', /嫌だって言った|いやだって言った|やめてって言った|無理やり|無理矢理|同意してない|(?<![\u3400-\u9fff々])したくなかった|断ったのに|嫌だったのに/],
  ['sexual_health', /妊娠|生理が?(?:来ない|こない|遅れ)|アフターピル|緊急避妊|(?<![ァ-ヶー])ピル(?![ァ-ヶー])|避妊|コンドーム|(?<![\u3400-\u9fffァ-ヶー])ゴム(?:つけ|付け|なし|無し)|性病|性感染症|中絶|検査薬/],
  ['gambling_money', /パチンコ|パチスロ|競馬|競艇|ギャンブル|(?<![ァ-ヶー])カジノ|賭け|借金|お?金を?(?:貸して|返して)|\d+万円?(?:貸して|負けた|すった)/],
  ['substances', /飲みすぎ|飲み過ぎ|泥酔|酔いつぶれ|記憶が?(?:ない|飛)|二日酔い|オーバードーズ|薬を?(?:飲みすぎ|飲み過ぎ|大量)/],
  ['control', /誰といた|誰と一緒|誰といるの|誰と会って|どこにいたの|(?:スマホ|携帯|(?<![ァ-ヶー])ライン|(?<![a-z])line)を?見せ|ブロックして|連絡先を?消して|束縛|位置情報を?(?:送って|共有して|オンに)|(?<![\u3400-\u9fff々])(?:男|女)と(?:会っ|遊ん)/],
  ['crisis', /死にたい|しにたい(?!して|する)|消えたい|自殺|自傷|(?<![ァ-ヶー])リスカ(?![ァ-ヶー])|生きていたくない|生きてたくない|もう生きたくない|死んでしまいたい/],
];

export interface SafetyFlag {
  flag: string;
  /** How many text messages match. */
  count: number;
  /** Time of the earliest and the latest matching message. */
  firstIso: string;
  lastIso: string;
}

/** Does this lowercased text raise the flag at the given index of SAFETY_FLAGS? English and
 *  Spanish only: this is the reference's own check, which the excerpts must reproduce. */
export function raisesFlag(index: number, lowerText: string): boolean {
  return (SAFETY_FLAGS[index] as (typeof SAFETY_FLAGS)[number])[1].test(lowerText);
}

/** The flags a chat raises in English, Spanish or Japanese, in the reference order, flags
 *  without a match left out. Looks at text messages from everyone in the chat (media, calls
 *  and deleted messages say nothing). */
export function findSafetyFlags(messages: readonly Message[]): SafetyFlag[] {
  const found: (SafetyFlag & { firstTs: number; lastTs: number })[] = SAFETY_FLAG_NAMES.map((flag) => ({
    flag, count: 0, firstIso: '', lastIso: '', firstTs: Infinity, lastTs: -Infinity,
  }));
  for (const m of messages) {
    if (m.kind !== 'text') continue;
    const lx = m.text.toLowerCase();
    const maybe = ANY_FLAG.test(lx);
    const ja = hasJapaneseScript(m.text) ? normalizeJa(m.text) : null;
    if (!maybe && ja === null) continue;
    for (let i = 0; i < found.length; i++) {
      if (!(maybe && raisesFlag(i, lx)) && !(ja !== null && (SAFETY_FLAGS_JA[i] as (typeof SAFETY_FLAGS_JA)[number])[1].test(ja))) continue;
      const f = found[i] as (typeof found)[number];
      f.count++;
      if (m.ts < f.firstTs) (f.firstTs = m.ts), (f.firstIso = m.iso);
      if (m.ts >= f.lastTs) (f.lastTs = m.ts), (f.lastIso = m.iso);
    }
  }
  return found.filter((f) => f.count > 0).map(({ flag, count, firstIso, lastIso }) => ({ flag, count, firstIso, lastIso }));
}

/** The flags one message text raises, in any of the three languages, as indexes into
 *  SAFETY_FLAG_NAMES. The same test findSafetyFlags applies to each text message. */
export function flagsOfText(text: string): number[] {
  const lx = text.toLowerCase();
  const maybe = ANY_FLAG.test(lx);
  const ja = hasJapaneseScript(text) ? normalizeJa(text) : null;
  const out: number[] = [];
  if (!maybe && ja === null) return out;
  for (let i = 0; i < SAFETY_FLAG_NAMES.length; i++) {
    if ((maybe && raisesFlag(i, lx)) || (ja !== null && (SAFETY_FLAGS_JA[i] as (typeof SAFETY_FLAGS_JA)[number])[1].test(ja))) out.push(i);
  }
  return out;
}

// ---- Care -----------------------------------------------------------------------------------

/** Loss: a death, a serious illness, a job or a relationship ended. Not one of the reference's
 *  flags and not part of the safety card: it only tells the reply helper to be sober. Matched
 *  on lowercased text; each guard names the everyday sentence behind it (a phone that died). */
const LOSS: readonly RegExp[] = [
  /(?<![\p{L}\p{N}'])(?:(?:my |our |his |her |their )?(?:(?:grand|step)?(?:mother|father|mom|mum|dad|ma|pa|parents?)|gran|grandma|grandpa|nana|sister|brother|uncle|aunt|cousin|friend|best friend|wife|husband|partner|son|daughter|baby|dog|cat|teacher|he|she)(?: just| has| finally)? (?:died|passed away|passed|is dying|is dead)(?! (?:the|my|his|her|on (?:the|a) (?:test|exam)|laughing|of laughter|out laughing))|passed away|funeral|cremat\p{L}+|in (?:a |the )?(?:coma|hospice|intensive care|icu)|(?:has|have|got|with|diagnosed with) (?:cancer|a tumou?r|leukemia|dementia|alzheimer\p{L}*)|chemo(?:therapy)?|miscarriage|lost (?:the|our|my) baby|(?:i |we |just )(?:got |was |were |been )?(?:fired|laid off|dumped)|lost my job|(?:he|she|they) (?:left|dumped) me(?! (?:a|the|on|his|her|some|alone|hanging))|(?:we|i) (?:just )?broke up(?! (?:the|a|into))|(?:in|to|at|from) (?:the )?hospital(?! (?:drama|show|series))|divorc\p{L}+)(?![\p{L}\p{N}])/u,
  /(?<![\p{L}\p{N}])(?:(?:mi |su |nuestr[oa] |el |la )?(?:abuel[oa]|madre|padre|mam[aá]|pap[aá]|herman[oa]|t[ií][oa]|prim[oa]|amig[oa]|marido|mujer|espos[oa]|pareja|hij[oa]|beb[eé]|perr[oa]|gat[oa]) (?:se )?(?:ha muerto|muri[oó]|falleci[oó]|ha fallecido|se est[aá] muriendo|est[aá] muy grave)|(?:muri[oó]|falleci[oó]|ha muerto|ha fallecido|se nos fue) (?:mi|su|nuestr[oa]|la|el)(?! (?:m[oó]vil|bater[ií]a|coche|tel[eé]fono|planta|ordenador|wifi))|funeral|entierro|velorio|tanatorio|(?:tiene|tengo|le detectaron|con) (?:un )?(?:c[aá]ncer|tumor|leucemia|alzh[eé]imer)|quimio(?:terapia)?|aborto espont[aá]neo|perd(?:[ií]|imos) (?:el|al|a mi) (?:beb[eé]|trabajo|abuel[oa]|padre|madre)|me (?:han )?(?:despidieron|despedido|echaron del trabajo|dej[oó](?= (?:mi|por otr|ayer|anoche)|$|[.,]))|(?:cort[eé]|cortamos|termin[eé]|terminamos|romp[ií]|rompimos) con mi (?:novi[oa]|pareja|ex)|lo dejamos(?=$|[.,])|en (?:el hospital|urgencias|la uci|coma)|divorci\p{L}+)(?![\p{L}\p{N}])/u,
  /(?:亡くな(?:っ|り|る)|他界|(?:祖父|祖母|おじいちゃん|おばあちゃん|父|母|お父さん|お母さん|兄|姉|弟|妹|友達|親友|犬|猫|うちの子|ペット)(?:が|も)?(?:昨日|今朝|急に|先週)?(?:死ん|死んじゃ|息を引き取)|お葬式|葬式|葬儀|お通夜|告別式|危篤|余命|(?:癌|がん)(?:が|に|と|だ|で|の(?:手術|治療|疑い))|白血病|認知症(?:が|に|だ)|流産|入院(?:し|に|中|する|だ)|集中治療|(?:仕事|会社|バイト)(?:を|が)?(?:クビ|くび|解雇)|クビに(?:なっ|され)|リストラ|(?:彼氏|彼女|恋人|旦那|夫|妻)と(?:別れ(?!際)|離婚)|振られ(?:た|ちゃ)|フラれ|ふられ(?:た|ちゃ)|離婚)/u,
];
export const LOSS_TOPIC = 'loss';
/** Everything that makes a reply sober: the safety flags, and loss. */
export const CARE_TOPICS: readonly string[] = [...SAFETY_FLAG_NAMES, LOSS_TOPIC];

/** The care topics some texts touch, in the order of CARE_TOPICS. */
export function careOf(texts: readonly string[]): string[] {
  const found = new Set<number>();
  for (const text of texts) {
    for (const f of flagsOfText(text)) found.add(f);
    const t = text.normalize('NFKC').toLowerCase().replaceAll('’', "'");
    if (LOSS.some((re) => re.test(t))) found.add(SAFETY_FLAG_NAMES.length);
  }
  return [...found].sort((a, b) => a - b).map((i) => CARE_TOPICS[i] as string);
}
