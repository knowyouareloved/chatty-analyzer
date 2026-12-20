import { describe, expect, it } from 'vitest';
import { hasJapaneseScript, hasKana, JA_AFFECTION, normalizeJa } from '../src/ja';

const hit = (re: RegExp, text: string): boolean => re.test(normalizeJa(text));

describe('Japanese: detection and normalisation', () => {
  it('detects kana, full-width or half-width', () => {
    expect(hasKana('おはよう')).toBe(true);
    expect(hasKana('カフェ')).toBe(true);
    expect(hasKana('ｵﾊﾖｳ')).toBe(true);
    expect(hasKana('你好，今天好吗')).toBe(false); // Chinese: kanji without kana
    expect(hasKana('hello ñ 😀')).toBe(false);
  });
  it('sees kanji as Japanese script for matching purposes', () => {
    expect(hasJapaneseScript('了解')).toBe(true);
    expect(hasJapaneseScript('ok!')).toBe(false);
  });
  it('normalises half-width kana and full-width letters', () => {
    expect(normalizeJa('ｺﾞﾒﾝ')).toBe('ゴメン');
    expect(normalizeJa('ＷＷＷ')).toBe('www');
  });
});

describe('Japanese: affection', () => {
  it('finds everyday ways of saying "I love you"', () => {
    for (const t of ['大好き', '大好きだよ', 'だいすき！', '愛してる', '愛してます', 'あいしてるよ', '好きだよ', 'すきだよ〜', 'ほんまに好きやで', '俺も。大好きだよ']) {
      expect([t, hit(JA_AFFECTION, t)]).toEqual([t, true]);
    }
  });
  it('does not count favourites, likes and unrelated words', () => {
    for (const t of ['大好きな映画', 'ラーメン好き', '好きな食べ物は？', 'すき焼き食べたい', '愛知県', 'おはよう', 'i love you']) {
      expect([t, hit(JA_AFFECTION, t)]).toEqual([t, false]);
    }
  });
});

import { JA_APOLOGY } from '../src/ja';

describe('Japanese: apologies', () => {
  it('finds casual and polite apologies', () => {
    for (const t of ['ごめん', 'ごめんね', 'ごめんなさい', 'ゴメン！', 'ｺﾞﾒﾝ', 'すみません', 'すいませんでした', '申し訳ない', '申し訳ありません', '許して🙏', 'ごめん、電車遅れてる']) {
      expect([t, hit(JA_APOLOGY, t)]).toEqual([t, true]);
    }
  });
  it('does not count other words', () => {
    for (const t of ['おはよう', '運が悪かった', '住みません', 'ゴマ', 'sorry']) {
      expect([t, hit(JA_APOLOGY, t)]).toEqual([t, false]);
    }
  });
});
