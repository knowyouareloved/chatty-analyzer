import { describe, expect, it } from 'vitest';
import { SAFETY_FLAG_NAMES, SAFETY_FLAGS } from '../src/safety';

/** Python: [f for f, rg in SAFETY_FLAGS.items() if re.search(rg, text.lower())] */
const flags = (text: string): string[] => SAFETY_FLAGS.filter(([, re]) => re.test(text.toLowerCase())).map(([f]) => f);

// Expected values were printed by the frozen Python reference for the same texts.
describe('safety flag patterns (English and Spanish, from the reference)', () => {
  it('keeps the six flags in the reference order', () => {
    expect(SAFETY_FLAG_NAMES).toEqual(['consent', 'sexual_health', 'gambling_money', 'substances', 'control', 'crisis']);
  });
  it('flags English phrases', () => {
    expect(flags('i was so drunk last night')).toEqual(['consent', 'substances']);
    expect(flags("I said no and you didn't listen")).toEqual(['consent']);
    expect(flags('im late, should i get a pregnancy test or plan b')).toEqual(['sexual_health']);
    expect(flags('lost 400 on the match')).toEqual(['gambling_money']);
    expect(flags('send me 2k pls')).toEqual(['gambling_money']);
    expect(flags('who were you with? let me check your phone')).toEqual(['control']);
    expect(flags('sometimes i want to die')).toEqual(['crisis']);
    expect(flags("he od'd")).toEqual(['substances']);
  });
  it('flags Spanish phrases, accents included', () => {
    expect(flags('estaba muy borracha')).toEqual(['consent', 'substances']);
    expect(flags('te dije que no')).toEqual(['consent']);
    expect(flags('creo que estoy embarazada')).toEqual(['sexual_health']);
    expect(flags('préstame 500, te debo ya mucho')).toEqual(['gambling_money']);
    expect(flags('¿con quién estabas? enséñame tu teléfono')).toEqual(['control']);
    expect(flags('eres muy celosa')).toEqual(['control']);
    expect(flags('ya no quiero vivir')).toEqual(['crisis']);
  });
  it('does not flag ordinary words that only contain a flagged one', () => {
    expect(flags('a standard castle')).toEqual([]);
    expect(flags('lost my keys')).toEqual([]);
    expect(flags('the casinos were closed')).toEqual([]);
    expect(flags('pasta tonight?')).toEqual([]);
    expect(flags('el torpedo')).toEqual([]);
  });
});

import { readFileSync } from 'node:fs';
import { findSafetyFlags, parseChat } from '../src/index';

describe('findSafetyFlags', () => {
  const chat = (lines: string[]) => parseChat(lines.join('\n'), { dateOrder: 'dmy' }).messages;

  it('reports each raised flag with its count and first and last time, in the reference order', () => {
    const msgs = chat([
      '[01/03/2025, 09:00:00] Ana: good morning',
      '[02/03/2025, 23:00:00] Ben: sometimes i want to die',
      '[03/03/2025, 10:00:00] Ana: lost 400 on the match',
      '[04/03/2025, 10:00:00] Ben: who were you with',
      '[05/03/2025, 10:00:00] Ana: me debes 50',
    ]);
    expect(findSafetyFlags(msgs)).toEqual([
      { flag: 'gambling_money', count: 2, firstIso: '2025-03-03T10:00:00', lastIso: '2025-03-05T10:00:00' },
      { flag: 'control', count: 1, firstIso: '2025-03-04T10:00:00', lastIso: '2025-03-04T10:00:00' },
      { flag: 'crisis', count: 1, firstIso: '2025-03-02T23:00:00', lastIso: '2025-03-02T23:00:00' },
    ]);
  });
  it('counts a message once per flag even when it matches twice, and under every flag it raises', () => {
    const msgs = chat(['[01/03/2025, 09:00:00] Ana: so drunk, so drunk', '[01/03/2025, 09:01:00] Ben: ok']);
    expect(findSafetyFlags(msgs).map((f) => [f.flag, f.count])).toEqual([['consent', 1], ['substances', 1]]);
  });
  it('looks at text messages only, from everyone', () => {
    const msgs = chat([
      '[01/03/2025, 09:00:00] Ana: hi', '[01/03/2025, 09:01:00] Ben: hey',
      '[01/03/2025, 09:02:00] Cy: i want to die',
      '[01/03/2025, 09:03:00] Ana: kill myself.jpg <attached: 1.jpg>',
    ]);
    expect(findSafetyFlags(msgs)).toEqual([{ flag: 'crisis', count: 1, firstIso: '2025-03-01T09:02:00', lastIso: '2025-03-01T09:02:00' }]);
  });
  it('uses the earliest and latest time even when the export is out of order', () => {
    const msgs = chat(['[05/03/2025, 10:00:00] Ana: casino night', '[01/03/2025, 10:00:00] Ben: casino?', '[03/03/2025, 10:00:00] Ana: casino!']);
    expect(findSafetyFlags(msgs)[0]).toEqual({ flag: 'gambling_money', count: 3, firstIso: '2025-03-01T10:00:00', lastIso: '2025-03-05T10:00:00' });
  });
  it('is empty for a chat with nothing to flag, and for no messages', () => {
    expect(findSafetyFlags(chat(['[01/03/2025, 09:00:00] Ana: pasta?', '[01/03/2025, 09:01:00] Ben: yes']))).toEqual([]);
    expect(findSafetyFlags([])).toEqual([]);
  });
  it('finds the money and control moments of the reference sample chat', () => {
    const text = readFileSync(new URL('../../reference/examples/sample_chat.txt', import.meta.url), 'utf8');
    const flags = findSafetyFlags(parseChat(text).messages);
    expect(flags.map((f) => f.flag)).toContain('gambling_money');
    for (const f of flags) expect(f.firstIso <= f.lastIso && f.count > 0).toBe(true);
  });
});

import { normalizeJa } from '../src/ja';
import { SAFETY_FLAGS_JA } from '../src/safety';

const jaFlags = (text: string): string[] => SAFETY_FLAGS_JA.filter(([, re]) => re.test(normalizeJa(text))).map(([f]) => f);

describe('safety flag patterns (Japanese, an addition to the reference)', () => {
  it('covers the same six flags in the same order', () => {
    expect(SAFETY_FLAGS_JA.map(([f]) => f)).toEqual(SAFETY_FLAG_NAMES);
  });
  it('flags consent, sexual health and money', () => {
    expect(jaFlags('嫌だって言ったのに')).toEqual(['consent']);
    expect(jaFlags('あのとき本当はしたくなかった')).toEqual(['consent']);
    expect(jaFlags('無理やりだったよね')).toEqual(['consent']);
    expect(jaFlags('生理が来ない…妊娠したかも')).toEqual(['sexual_health']);
    expect(jaFlags('アフターピルもらってきた')).toEqual(['sexual_health']);
    expect(jaFlags('ピル飲んでる？')).toEqual(['sexual_health']);
    expect(jaFlags('またパチンコで3万負けた')).toEqual(['gambling_money']);
    expect(jaFlags('お金貸してくれない？')).toEqual(['gambling_money']);
    expect(jaFlags('借金のこと黙っててごめん')).toEqual(['gambling_money']);
  });
  it('flags substances, control and crisis', () => {
    expect(jaFlags('昨日飲みすぎて記憶ない')).toEqual(['substances']);
    expect(jaFlags('二日酔いで死にそう')).toEqual(['substances']);
    expect(jaFlags('昨日誰といたの？')).toEqual(['control']);
    expect(jaFlags('スマホ見せてよ')).toEqual(['control']);
    expect(jaFlags('その人ブロックして')).toEqual(['control']);
    expect(jaFlags('束縛きついって言われた')).toEqual(['control']);
    expect(jaFlags('もう死にたい')).toEqual(['crisis']);
    expect(jaFlags('消えたい')).toEqual(['crisis']);
    expect(jaFlags('ﾘｽｶしちゃった')).toEqual(['crisis']);
  });
  it('does not flag everyday messages that share characters', () => {
    for (const t of ['スピルバーグの映画みた', 'アピールがすごい', 'サンプルもらった', 'おはよう', '映画たのしみ', '写真見せて', '位置情報', 'オカジノさん',
      '今日は飲み会', '記憶力いいね', '死ぬほど笑った', '誰と行くの？', 'お金ないわ']) {
      expect([t, jaFlags(t)]).toEqual([t, []]);
    }
  });
});

describe('Japanese safety flags: ordinary sentences found in review', () => {
  // Each of these raised a flag before. They are everyday sentences a native reader would
  // never connect with the topic, so the card lost its meaning on an ordinary chat.
  it('does not flag family, partners and friends for "control"', () => {
    for (const t of ['彼女と会ってきた', '長男と遊んだ', '次女と遊んでた', 'オンライン見せて', 'deadline見せて']) {
      expect([t, jaFlags(t)]).toEqual([t, []]);
    }
    expect(jaFlags('他の男と会ってたでしょ')).toEqual(['control']);
    expect(jaFlags('また女と遊んでたの？')).toEqual(['control']);
    expect(jaFlags('ライン見せて')).toEqual(['control']);
    expect(jaFlags('line見せてよ')).toEqual(['control']);
  });
  it('does not flag に対して written in hiragana, or katakana words containing リスカ, for "crisis"', () => {
    for (const t of ['わたしにたいして冷たい', '推しにたいして失礼', 'かれしにたいする態度', 'ポリスカーが来た', 'アリスカフェ行こ']) {
      expect([t, jaFlags(t)]).toEqual([t, []]);
    }
    expect(jaFlags('もうしにたい')).toEqual(['crisis']);
    expect(jaFlags('しにたいし消えたい')).toEqual(['crisis']);
    expect(jaFlags('リスカした')).toEqual(['crisis']);
    expect(jaFlags('またリスカ…')).toEqual(['crisis']);
  });
  it('does not flag "did not want to fight / bother you" for "consent"', () => {
    for (const t of ['喧嘩したくなかった', '邪魔したくなかった', '無理したくなかっただけ', '心配させたくなかった']) {
      expect([t, jaFlags(t)]).toEqual([t, []]);
    }
    expect(jaFlags('本当はしたくなかった')).toEqual(['consent']);
    expect(jaFlags('キスしたくなかった')).toEqual(['consent']);
  });
  it('does not flag hair ties and rubber bands for "sexual health"', () => {
    for (const t of ['髪ゴムつけてる', '輪ゴムなしで止めた', 'ヘアゴムつけ忘れた']) {
      expect([t, jaFlags(t)]).toEqual([t, []]);
    }
    expect(jaFlags('ゴムつけてって言ったよね')).toEqual(['sexual_health']);
    expect(jaFlags('ちゃんとゴム付けて')).toEqual(['sexual_health']);
  });
});

describe('findSafetyFlags covers English, Spanish and Japanese', () => {
  it('counts one flag across the three languages', () => {
    const line = parseChat('2025/04/04(金)\n20:00\tさくら\tもう死にたい\n20:01\tはると\tどうしたの\n20:02\tさくら\tme quiero morir\n20:03\tさくら\ti want to die\n').messages;
    expect(findSafetyFlags(line)).toEqual([{ flag: 'crisis', count: 3, firstIso: '2025-04-04T20:00:00', lastIso: '2025-04-04T20:03:00' }]);
  });
  it('finds Japanese flags in a WhatsApp chat too, in the reference order', () => {
    const msgs = parseChat('[01/03/2025, 09:00:00] Ana: 昨日誰といたの？\n[01/03/2025, 09:01:00] Ben: またパチンコで3万負けた\n[02/03/2025, 09:02:00] Ana: スマホ見せて').messages;
    expect(findSafetyFlags(msgs)).toEqual([
      { flag: 'gambling_money', count: 1, firstIso: '2025-03-01T09:01:00', lastIso: '2025-03-01T09:01:00' },
      { flag: 'control', count: 2, firstIso: '2025-03-01T09:00:00', lastIso: '2025-03-02T09:02:00' },
    ]);
  });
  it('counts a message once when it matches in two languages', () => {
    const msgs = parseChat('[01/03/2025, 09:00:00] Ana: 死にたい i want to die\n[01/03/2025, 09:01:00] Ben: ?').messages;
    expect(findSafetyFlags(msgs)).toEqual([{ flag: 'crisis', count: 1, firstIso: '2025-03-01T09:00:00', lastIso: '2025-03-01T09:00:00' }]);
  });
  it('raises nothing on the synthetic Japanese LINE fixture, which is an ordinary happy chat', () => {
    const msgs = parseChat(readFileSync(new URL('./fixtures/line-ja.txt', import.meta.url), 'utf8')).messages;
    expect(findSafetyFlags(msgs)).toEqual([]);
  });
});

import { flagsOfText, findSafetyFlags as findAll, SAFETY_FLAG_NAMES as NAMES } from '../src/safety';
import { genMessages as genForFlags } from './helpers/gen';

describe('flagsOfText', () => {
  const names = (text: string): string[] => flagsOfText(text).map((i) => NAMES[i] as string);
  it('names the flags of one message in each language', () => {
    expect(names('lost 400 on the match lol')).toEqual(['gambling_money']);
    expect(names('estaba muy borracha, te dije que no')).toEqual(['consent', 'substances']);
    expect(names('もう消えたい')).toEqual(['crisis']);
    expect(names('pasta tonight?')).toEqual([]);
  });
  it('agrees with findSafetyFlags on generated chats', () => {
    for (let seed = 0; seed < 30; seed++) {
      const messages = genForFlags(seed, { count: 80 });
      const counts = new Map<string, number>();
      for (const m of messages) if (m.kind === 'text') for (const i of flagsOfText(m.text)) counts.set(NAMES[i] as string, (counts.get(NAMES[i] as string) ?? 0) + 1);
      expect(Object.fromEntries(findAll(messages).map((f) => [f.flag, f.count])), `seed ${seed}`).toEqual(Object.fromEntries(counts));
    }
  });
});
