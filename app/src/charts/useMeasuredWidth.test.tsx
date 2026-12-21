import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from '../test/render';
import { useMeasuredWidth } from './useMeasuredWidth';

function Probe() {
  const [ref, width] = useMeasuredWidth<HTMLDivElement>();
  return <div ref={ref} data-width={width} />;
}

afterEach(() => vi.unstubAllGlobals());

describe('useMeasuredWidth', () => {
  it('uses the mockup width where the browser cannot observe sizes', () => {
    vi.stubGlobal('ResizeObserver', undefined);
    expect(render(<Probe />).container.querySelector('div')!.dataset.width).toBe('320');
  });

  it('follows the width the element is given, rounded to whole pixels', () => {
    let report: (entries: { contentRect: { width: number } }[]) => void = () => undefined;
    const disconnect = vi.fn();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: typeof report) {
          report = callback;
        }
        observe() {}
        disconnect = disconnect;
      },
    );
    const view = render(<Probe />);
    act(() => report([{ contentRect: { width: 811.6 } }]));
    expect(view.container.querySelector('div')!.dataset.width).toBe('812');
    // A hidden element reports 0: keep the last real width rather than collapsing the chart.
    act(() => report([{ contentRect: { width: 0 } }]));
    expect(view.container.querySelector('div')!.dataset.width).toBe('812');
    view.unmount();
    expect(disconnect).toHaveBeenCalled();
  });
});
