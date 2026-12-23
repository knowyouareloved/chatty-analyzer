import { describe, expect, it, vi } from 'vitest';
import { registerServiceWorker } from './register';

class FakeTarget {
  private listeners = new Map<string, (() => void)[]>();
  addEventListener(type: string, fn: () => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn]);
  }
  fire(type: string) {
    for (const fn of this.listeners.get(type) ?? []) fn();
  }
}

class FakeWorker extends FakeTarget {
  postMessage = vi.fn();
  constructor(public state: string) {
    super();
  }
  become(state: string) {
    this.state = state;
    this.fire('statechange');
  }
}

class FakeRegistration extends FakeTarget {
  installing: FakeWorker | null = null;
  waiting: FakeWorker | null = null;
}

function setup(controlled: boolean) {
  const registration = new FakeRegistration();
  const container = Object.assign(new FakeTarget(), {
    controller: controlled ? {} : null,
    register: vi.fn(async () => registration),
  });
  const events = { onOfflineReady: vi.fn(), onUpdateReady: vi.fn() };
  const reload = vi.fn();
  const start = () =>
    registerServiceWorker(events, { container: container as unknown as ServiceWorkerContainer, reload });
  return { registration, container, events, reload, start };
}

describe('service worker registration', () => {
  it('registers sw.js relative to the page, scoped to the app\'s own path', async () => {
    const s = setup(false);
    expect(await s.start()).toBe(true);
    expect(s.container.register).toHaveBeenCalledWith('./sw.js', { scope: './' });
  });

  it('says the app works offline after the first install, and does not call it an update', async () => {
    const s = setup(false);
    const worker = new FakeWorker('installing');
    s.registration.installing = worker;
    await s.start();
    expect(s.events.onOfflineReady).not.toHaveBeenCalled();
    worker.become('installed');
    expect(s.events.onOfflineReady).toHaveBeenCalledTimes(1);
    expect(s.events.onUpdateReady).not.toHaveBeenCalled();
  });

  it('does not reload when the first worker takes control', async () => {
    const s = setup(false);
    await s.start();
    s.container.fire('controllerchange');
    expect(s.reload).not.toHaveBeenCalled();
  });

  it('offers an update when a new version installs over a running one', async () => {
    const s = setup(true);
    await s.start();
    const worker = new FakeWorker('installing');
    s.registration.installing = worker;
    s.registration.fire('updatefound');
    worker.become('installed');
    expect(s.events.onUpdateReady).toHaveBeenCalledTimes(1);
    expect(s.events.onOfflineReady).not.toHaveBeenCalled();
    // Nothing switches until the user asks.
    expect(worker.postMessage).not.toHaveBeenCalled();
    expect(s.reload).not.toHaveBeenCalled();
  });

  it('treats a tab that is open since the very first visit like any other when a new version comes', async () => {
    const s = setup(false);
    await s.start();
    s.container.fire('controllerchange'); // the first worker takes this page over
    const next = new FakeWorker('installing');
    s.registration.installing = next;
    s.registration.fire('updatefound');
    next.become('installed');
    expect(s.events.onUpdateReady).toHaveBeenCalledTimes(1);
    expect(s.events.onOfflineReady).not.toHaveBeenCalled();
    s.container.fire('controllerchange'); // Reload was pressed in another tab
    expect(s.reload).toHaveBeenCalledTimes(1);
  });

  it('switches and reloads once, only after the user accepts', async () => {
    const s = setup(true);
    const waiting = new FakeWorker('installed');
    s.registration.waiting = waiting;
    await s.start();
    const apply = s.events.onUpdateReady.mock.calls[0]![0] as () => void;
    apply();
    expect(waiting.postMessage).toHaveBeenCalledWith('skip-waiting');
    s.container.fire('controllerchange');
    s.container.fire('controllerchange');
    expect(s.reload).toHaveBeenCalledTimes(1);
  });

  it('carries on without offline support when registration fails or is unsupported', async () => {
    const s = setup(false);
    s.container.register.mockRejectedValueOnce(new Error('insecure'));
    expect(await s.start()).toBe(false);
    const events = { onOfflineReady: vi.fn(), onUpdateReady: vi.fn() };
    expect(await registerServiceWorker(events)).toBe(false);
  });
});
