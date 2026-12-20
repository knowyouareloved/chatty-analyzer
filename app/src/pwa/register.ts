// The page's side of the service worker: register it, notice when the app is ready for
// offline use, notice when a new version is waiting, and switch to it only when asked.

export interface PwaEvents {
  /** The shell is cached for the first time: the app now opens with no network. */
  onOfflineReady(): void;
  /** A new version is installed and waiting; `apply` switches to it and reloads. */
  onUpdateReady(apply: () => void): void;
}

export interface PwaOptions {
  container?: ServiceWorkerContainer;
  /** Where sw.js lives, relative to the page (the app is served from a sub-path). */
  scriptUrl?: string;
  reload?: () => void;
}

export function serviceWorkerSupported(): boolean {
  return typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
}

/** Register the service worker. Resolves false where there is none to register. */
export async function registerServiceWorker(events: PwaEvents, options: PwaOptions = {}): Promise<boolean> {
  const container = options.container ?? (serviceWorkerSupported() ? navigator.serviceWorker : undefined);
  if (!container) return false;
  const reload = options.reload ?? (() => window.location.reload());

  // True when a worker already controlled this page at load: only then is a newly installed
  // worker an *update* rather than the first install.
  const hadController = Boolean(container.controller);
  let reloading = false;
  container.addEventListener('controllerchange', () => {
    // Fires when the waiting worker takes over after the user pressed Reload.
    if (!hadController || reloading) return;
    reloading = true;
    reload();
  });

  let registration: ServiceWorkerRegistration;
  try {
    registration = await container.register(options.scriptUrl ?? './sw.js', { scope: './' });
  } catch {
    return false;
  }

  const announce = (worker: ServiceWorker) => {
    if (hadController) events.onUpdateReady(() => worker.postMessage('skip-waiting'));
    else events.onOfflineReady();
  };

  const watch = (worker: ServiceWorker | null) => {
    if (!worker) return;
    if (worker.state === 'installed') {
      announce(worker);
      return;
    }
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed') announce(worker);
    });
  };

  // A version that finished installing during an earlier visit and is still waiting.
  if (registration.waiting && hadController) announce(registration.waiting);
  watch(registration.installing);
  registration.addEventListener('updatefound', () => watch(registration.installing));
  return true;
}
