// A small pack of current slang, written by hand. It is dated because slang goes stale: the
// date travels with the request, so the model knows how old the words are, and the whole pack
// can be replaced by editing this one file. Nothing here was collected from any network or
// from anybody's messages.
//
// VERIFY: the words are the author's knowledge at the date below. Before a release, let someone
// aged 18 to 25 in each language strike what sounds old, and set a new date.
import type { SlangEntry, ReplyLang } from './reply-types';

export const SLANG_DATE = '2026-12';

export const SLANG: Readonly<Record<ReplyLang, readonly SlangEntry[]>> = {
  en: [
    { term: 'lowkey', meaning: 'a little, or quietly' },
    { term: 'ngl', meaning: 'not going to lie: honestly' },
    { term: 'say less', meaning: 'understood, I am in' },
    { term: 'bet', meaning: 'ok, agreed' },
    { term: 'fr', meaning: 'for real' },
    { term: 'im down', meaning: 'I would like to do that' },
    { term: 'thats so valid', meaning: 'that makes sense, fair enough' },
    { term: 'no bc', meaning: 'opens a strong agreement' },
  ],
  es: [
    { term: 'literal', meaning: 'exactamente, tal cual' },
    { term: 'qué fuerte', meaning: 'expresa sorpresa' },
    { term: 'me renta', meaning: 'me apetece, me compensa (España)' },
    { term: 'de una', meaning: 'sí, sin dudarlo (Latinoamérica)' },
    { term: 'me da cosa', meaning: 'me da un poco de vergüenza o apuro' },
    { term: 'en plan', meaning: 'como, o sea (España)' },
    { term: 'qué padre', meaning: 'qué bien (México)' },
    { term: 'tal cual', meaning: 'estoy de acuerdo' },
  ],
  ja: [
    { term: 'それな', meaning: '強く同意するとき' },
    { term: 'りょ', meaning: '了解の短い形' },
    { term: 'ガチで', meaning: '本当に' },
    { term: 'えぐい', meaning: '程度がすごい' },
    { term: 'わかりみ', meaning: '気持ちがよくわかる' },
    { term: '尊い', meaning: 'とても好きで大切に感じる' },
    { term: 'あーね', meaning: 'なるほど、と軽く受けるとき' },
    { term: 'メロい', meaning: '夢中になるほど魅力的' },
  ],
};
