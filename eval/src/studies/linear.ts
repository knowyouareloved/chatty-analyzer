// A small linear classifier (logistic regression on hashed words and character n-grams), the
// other way to build a stop coach: learn it from examples instead of writing rules.
import { rng } from '../rng';

export const BITS = 13;
const SIZE = 1 << BITS;

const hash = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h ^ (h >>> 15)) & (SIZE - 1);
};

/** Features of a text: words, word pairs, and runs of 2 to 4 characters inside the text. */
export function featuresOf(text: string): number[] {
  const t = text.normalize('NFKC').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').replace(/[’']/g, '');
  const out = new Set<number>();
  const words = t.match(/[\p{L}\p{N}]+/gu) ?? [];
  words.forEach((w, i) => {
    out.add(hash(`w:${w}`));
    if (i > 0) out.add(hash(`p:${words[i - 1]} ${w}`));
  });
  const chars = [...` ${t} `];
  const ja = /[\u3040-\u30ff\u3400-\u9fff]/.test(t);
  for (const n of ja ? [1, 2, 3] : [3, 4, 5]) for (let i = 0; i + n <= chars.length; i++) out.add(hash(`c${n}:${chars.slice(i, i + n).join('')}`));
  return [...out];
}

export interface Linear { weights: Float64Array; bias: number }
export interface Example { text: string; stop: boolean }

export function train(examples: readonly Example[], seed = 5, epochs = 40, l2 = 1e-3): Linear {
  const r = rng(seed);
  const data = examples.map((e) => ({ f: featuresOf(e.text), y: e.stop ? 1 : 0 }));
  const weights = new Float64Array(SIZE);
  let bias = 0;
  for (let e = 0; e < epochs; e++) {
    const rate = 0.5 / (1 + e * 0.3);
    for (let i = data.length - 1; i > 0; i--) { const j = r.below(i + 1); [data[i], data[j]] = [data[j]!, data[i]!]; }
    for (const { f, y } of data) {
      const k = 1 / Math.sqrt(f.length || 1);
      let z = bias;
      for (const i of f) z += k * (weights[i] as number);
      const g = 1 / (1 + Math.exp(-z)) - y;
      bias -= rate * 0.1 * g;
      for (const i of f) weights[i] = (weights[i] as number) * (1 - rate * l2) - rate * g * k;
    }
  }
  return { weights, bias };
}

export function scoreText(m: Linear, text: string): number {
  const f = featuresOf(text);
  const k = 1 / Math.sqrt(f.length || 1);
  return 1 / (1 + Math.exp(-(m.bias + f.reduce((s, i) => s + k * (m.weights[i] as number), 0))));
}
