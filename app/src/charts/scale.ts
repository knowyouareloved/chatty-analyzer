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

/** The drawing area, in viewBox units. Taken from DESIGN's overview mockup. */
export const FRAME = { width: 320, height: 172, left: 34, right: 318, top: 8, bottom: 150, labelY: 166 } as const;

export interface BarRect {
  x: number;
  width: number;
}

/** Where bar `i` of `n` sits: slots of equal width, a bar at most 14 units wide centred in each. */
export function barSlot(i: number, n: number): BarRect {
  const slot = (FRAME.right - FRAME.left) / Math.max(n, 1);
  const width = Math.max(1, Math.min(14, slot - 3));
  return { x: FRAME.left + i * slot + (slot - width) / 2, width };
}

export function yFor(value: number, top: number): number {
  const span = FRAME.bottom - FRAME.top;
  return FRAME.bottom - (Math.max(0, value) / top) * span;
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
export function stackedBar(i: number, n: number, you: number, them: number, top: number): StackedBar {
  const { x, width } = barSlot(i, n);
  const yYou = yFor(you, top);
  const yTotal = yFor(you + them, top);
  if (you <= 0 && them <= 0) return { you: null, them: null };
  if (them <= 0) return { you: roundTopBar(x, width, FRAME.bottom, yYou), them: null };
  if (you <= 0) return { you: null, them: roundTopBar(x, width, FRAME.bottom, yTotal) };
  // Both: leave a hairline gap between them, taken from the upper part.
  const themBottom = Math.max(yTotal, yYou - GAP);
  return {
    you: flatBar(x, width, FRAME.bottom, yYou),
    them: roundTopBar(x, width, themBottom, Math.min(yTotal, themBottom)),
  };
}
