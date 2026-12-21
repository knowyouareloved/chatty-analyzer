import { useEffect, useRef, useState, type RefObject } from 'react';

/**
 * The width a chart is given on the page, in CSS pixels. DESIGN: "draw at the measured width
 * instead of scaling the SVG", so text and strokes keep their size on a phone and a desktop.
 * Until measured, and where ResizeObserver is missing, the mockup's 320 is used.
 */
export function useMeasuredWidth<E extends Element>(fallback = 320): [RefObject<E>, number] {
  const ref = useRef<E>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver !== 'function') return;
    const observer = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w && w > 0) setWidth(Math.round(w));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}
