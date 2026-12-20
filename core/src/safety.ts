// Safety flags: topics a report must look at carefully before anything playful (consent,
// sexual health, money, substances, control, crisis). The English and Spanish patterns are
// copied character for character from reference/chatty_analyzer/stats.py `SAFETY_FLAGS`.
// They are searched in the lowercased text of text messages.
import type { Message } from './model';
import { pyRegex } from './pyre';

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
export const SAFETY_FLAGS: readonly (readonly [flag: string, pattern: RegExp])[] = Object.entries(SAFETY_FLAGS_PY).map(
  ([flag, source]) => [flag, pyRegex(source)] as const,
);

export interface SafetyFlag {
  flag: string;
  /** How many text messages match. */
  count: number;
  /** Time of the earliest and the latest matching message. */
  firstIso: string;
  lastIso: string;
}

/** Does this lowercased text raise the flag at the given index of SAFETY_FLAGS? */
export function raisesFlag(index: number, lowerText: string): boolean {
  return (SAFETY_FLAGS[index] as (typeof SAFETY_FLAGS)[number])[1].test(lowerText);
}

/** The flags a chat raises, in the reference order, flags without a match left out. Looks at
 *  text messages from everyone in the chat (media, calls and deleted messages say nothing). */
export function findSafetyFlags(messages: readonly Message[]): SafetyFlag[] {
  const found: (SafetyFlag & { firstTs: number; lastTs: number })[] = SAFETY_FLAG_NAMES.map((flag) => ({
    flag, count: 0, firstIso: '', lastIso: '', firstTs: Infinity, lastTs: -Infinity,
  }));
  for (const m of messages) {
    if (m.kind !== 'text') continue;
    const lx = m.text.toLowerCase();
    for (let i = 0; i < found.length; i++) {
      if (!raisesFlag(i, lx)) continue;
      const f = found[i] as (typeof found)[number];
      f.count++;
      if (m.ts < f.firstTs) (f.firstTs = m.ts), (f.firstIso = m.iso);
      if (m.ts >= f.lastTs) (f.lastTs = m.ts), (f.lastIso = m.iso);
    }
  }
  return found.filter((f) => f.count > 0).map(({ flag, count, firstIso, lastIso }) => ({ flag, count, firstIso, lastIso }));
}
