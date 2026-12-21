// The arithmetic behind the hand-drawn charts. Pure functions, no DOM.

/** Steps a y-axis may use, as multiples of a power of ten. */
const NICE = [1, 2, 2.5, 3, 4, 5, 6, 8, 10];

/**
 * A y-axis with exactly three gridlines (0, middle, top) whose labels are round numbers:
 * 1,093 gives 600 and 1,200. The top is the smallest such number not below `max`.
 */
export function niceAxis(max: number): { top: number; mid: number } {
  if (!(max > 0)) return { top: 2, mid: 1 };
  const half = max / 2;
  const power = Math.pow(10, Math.floor(Math.log10(half)));
  for (const n of NICE) {
    const step = n * power;
    // Counts are whole numbers: a step of 0.5 messages would be nonsense.
    if (step >= half - 1e-9 && Number.isInteger(step)) return { top: step * 2, mid: step };
  }
  const step = 10 * power;
  return { top: step * 2, mid: step };
}

/** The drawing area in CSS pixels: the chart is drawn at the width it is given, never scaled,
 *  so text and strokes keep their size on a phone and on a desktop alike. */
export interface Frame {
  width: number;
  height: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
  labelY: number;
}

/** DESIGN's mockup frame is 320 wide; other widths keep its margins and height. */
export function frameFor(width = 320): Frame {
  const w = Math.max(160, Math.round(width));
  return { width: w, height: 172, left: 34, right: w - 2, top: 8, bottom: 150, labelY: 166 };
}

export const FRAME: Frame = frameFor(320);

export interface BarRect {
  x: number;
  width: number;
}

/** However few bars there are, one never becomes a slab. */
const MAX_BAR = 28;

/** Where bar `i` of `n` sits: slots of equal width with the bar centred in each. A bar is
 *  14 px at the mockup's width and grows a little, never past its slot, on wider charts. */
export function barSlot(i: number, n: number, frame: Frame = FRAME): BarRect {
  const slot = (frame.right - frame.left) / Math.max(n, 1);
  const width = Math.max(1, Math.min(slot - 3, MAX_BAR, Math.max(14, slot * 0.6)));
  return { x: frame.left + i * slot + (slot - width) / 2, width };
}

export function yFor(value: number, top: number, frame: Frame = FRAME): number {
  const span = frame.bottom - frame.top;
  return frame.bottom - (Math.max(0, value) / top) * span;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** A bar from y0 (bottom) up to y1 with a flat top. */
export function flatBar(x: number, width: number, y0: number, y1: number): string {
  return `M${r2(x)} ${r2(y0)}V${r2(y1)}h${r2(width)}V${r2(y0)}z`;
}

/** A bar whose top is round, like the end of a pen stroke. The radius shrinks for short bars. */
export function roundTopBar(x: number, width: number, y0: number, y1: number): string {
  const r = Math.max(0, Math.min(width / 2, y0 - y1));
  if (r === 0) return flatBar(x, width, y0, y1);
  return (
    `M${r2(x)} ${r2(y0)}V${r2(y1 + r)}a${r2(r)} ${r2(r)} 0 0 1 ${r2(r)} ${r2(-r)}` +
    `h${r2(width - 2 * r)}a${r2(r)} ${r2(r)} 0 0 1 ${r2(r)} ${r2(r)}V${r2(y0)}z`
  );
}

export interface StackedBar {
  you: string | null;
  them: string | null;
}

/** Gap between the two parts of a stack, in viewBox units. */
const GAP = 1.5;

/**
 * The two paths of one stacked bar: "you" at the bottom, "them" on top. Whichever part ends
 * the stack gets the round top. A part with a value of zero is not drawn at all.
 */
export function stackedBar(i: number, n: number, you: number, them: number, top: number, frame: Frame = FRAME): StackedBar {
  const { x, width } = barSlot(i, n, frame);
  const yYou = yFor(you, top, frame);
  const yTotal = yFor(you + them, top, frame);
  if (you <= 0 && them <= 0) return { you: null, them: null };
  if (them <= 0) return { you: roundTopBar(x, width, frame.bottom, yYou), them: null };
  if (you <= 0) return { you: null, them: roundTopBar(x, width, frame.bottom, yTotal) };
  // Both: leave a hairline gap between them, taken from the upper part.
  const themBottom = Math.max(yTotal, yYou - GAP);
  return {
    you: flatBar(x, width, frame.bottom, yYou),
    them: roundTopBar(x, width, themBottom, Math.min(yTotal, themBottom)),
  };
}

/** A horizontal stroke with round ends from x0 to x1, `height` thick, its top at `y`. */
export function pill(x0: number, x1: number, y: number, height: number): string {
  const r = height / 2;
  const w = Math.max(x1 - x0, height); // never thinner than a dot
  return (
    `M${r2(x0 + r)} ${r2(y)}h${r2(w - height)}a${r2(r)} ${r2(r)} 0 0 1 0 ${r2(height)}` +
    `h${r2(-(w - height))}a${r2(r)} ${r2(r)} 0 0 1 0 ${r2(-height)}z`
  );
}

/**
 * The two strokes of a split bar across `width`: the first part's share (0..1) on the left,
 * the rest on the right, a small gap between. A part with no share is not drawn.
 */
export function splitPills(share: number, width: number, y: number, height: number, gap = 3): { a: string | null; b: string | null } {
  const s = Math.min(1, Math.max(0, share));
  if (s <= 0) return { a: null, b: pill(0, width, y, height) };
  if (s >= 1) return { a: pill(0, width, y, height), b: null };
  // Each side keeps at least a dot, so a 1% share is still visible.
  const cut = Math.min(width - height - gap, Math.max(height, s * width - gap / 2));
  return { a: pill(0, cut, y, height), b: pill(cut + gap, width, y, height) };
}

/** The centre of slot `i` of `n` along the x axis: where a line chart puts its point. */
export function xCentre(i: number, n: number, frame: Frame = FRAME): number {
  const slot = (frame.right - frame.left) / Math.max(n, 1);
  return frame.left + (i + 0.5) * slot;
}

/** A line through one value per slot, as an SVG path. Empty for no values. */
export function linePath(values: readonly number[], top: number, frame: Frame = FRAME): string {
  return values
    .map((v, i) => `${i === 0 ? 'M' : 'L'}${r2(xCentre(i, values.length, frame))} ${r2(yFor(v, top, frame))}`)
    .join('');
}

/** A y-axis for numbers that need not be whole (average lengths): 0, middle, top. */
export function looseAxis(max: number): { top: number; mid: number } {
  return max >= 2 ? niceAxis(max) : { top: 2, mid: 1 };
}
