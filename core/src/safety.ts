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
