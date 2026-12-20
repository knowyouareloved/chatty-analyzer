import { createEngine, type Engine, type WorkerLike } from './client';

export type { Engine, EngineMode, Progress } from './client';

/** The app's engine: a module worker when the browser can start one, otherwise the page. */
export function startEngine(): Engine {
  const canSpawn = typeof Worker === 'function';
  return createEngine({
    spawn: canSpawn
      ? () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'rumu-engine' }) as WorkerLike
      : undefined,
    loadLocal: () => import('./local').then((m) => m.runLocally),
  });
}
