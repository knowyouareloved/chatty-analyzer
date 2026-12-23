// A small linear classifier: logistic regression on hashed words and character runs, the other
// way to build a stop coach: learn it from examples instead of writing rules. It is worse than
// rules at stopping and good at doubting (core/src/doubt.ts), which is what it is used for.
import { DOUBT_BITS, doubtFeatures } from '../../../core/src/doubt';
import { rng } from '../rng';

export interface Linear { weights: Float64Array; bias: number }
export interface Example { text: string; stop: boolean }

export function train(examples: readonly Example[], seed = 5, epochs = 40, l2 = 1e-3): Linear {
  const r = rng(seed);
  const data = examples.map((e) => ({ f: doubtFeatures(e.text), y: e.stop ? 1 : 0 }));
  const weights = new Float64Array(1 << DOUBT_BITS);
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
  const f = doubtFeatures(text);
  const k = 1 / Math.sqrt(f.length || 1);
  return 1 / (1 + Math.exp(-(m.bias + f.reduce((s, i) => s + k * (m.weights[i] as number), 0))));
}

/** One signed byte for each weight: the largest becomes 127. */
export function quantise(m: Linear): { bytes: Int8Array; scale: number; bias: number } {
  const scale = m.weights.reduce((a, w) => Math.max(a, Math.abs(w)), 0) / 127;
  return { bytes: Int8Array.from(m.weights, (w) => Math.round(w / scale)), scale, bias: m.bias };
}
