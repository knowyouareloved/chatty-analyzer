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

import { JA_LEXICON } from '../src/ja';

const jaLabels = (text: string): string[] => JA_LEXICON.filter(([, re]) => re.test(normalizeJa(text))).map(([label]) => label);

describe('Japanese: phrase ledger', () => {
  it('lists its labels in a fixed order', () => {
    expect(JA_LEXICON.map(([label]) => label)).toEqual(['おはよう', 'おやすみ', 'ありがとう', 'ごめん', '会いたい', 'かわいい', 'おつかれ',
      '今どこ', '怒ってる？', 'さみしい', '笑 / www', '了解']);
  });
  it('labels greetings and thanks', () => {
    expect(jaLabels('おはよ〜 今日も早いね')).toEqual(['おはよう']);
    expect(jaLabels('おはようございます')).toEqual(['おはよう']);
    expect(jaLabels('おやすみなさい')).toEqual(['おやすみ']);
    expect(jaLabels('今日ありがとう！おつかれさま')).toEqual(['ありがとう', 'おつかれ']);
    expect(jaLabels('お疲れ様です')).toEqual(['おつかれ']);
  });
  it('labels feelings and check-ins', () => {
    expect(jaLabels('会いたい…さみしいよ')).toEqual(['会いたい', 'さみしい']);
    expect(jaLabels('早く逢いたいな')).toEqual(['会いたい']);
    expect(jaLabels('その服可愛いね')).toEqual(['かわいい']);
    expect(jaLabels('今どこ？')).toEqual(['今どこ']);
    expect(jaLabels('もしかして怒ってる？')).toEqual(['怒ってる？']);
    expect(jaLabels('ごめんね、了解！')).toEqual(['ごめん', '了解']);
    expect(jaLabels('りょ')).toEqual(['了解']);
  });
  it('labels laughter written as 笑, www, a final w, or 草', () => {
    for (const t of ['うまそう笑', 'それな（笑）', '笑笑', 'なにこれwww', 'なにこれｗｗｗ', 'まじかw', '草', 'それは草ww', 'ウケる笑。']) {
      expect([t, jaLabels(t)]).toEqual([t, ['笑 / www']]);
    }
  });
  it('does not mistake other words for laughter or phrases', () => {
    for (const t of ['笑顔がすてき', '笑うしかない', '可笑しい話', '草むしりした', '草原に行きたい', 'www.example.com 見て', 'wow', 'awww', '料理した', '旅行いこう']) {
      expect([t, jaLabels(t)]).toEqual([t, []]);
    }
  });
});
