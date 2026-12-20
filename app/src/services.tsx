import { createContext, useContext, type ReactNode } from 'react';
import type { Engine } from './engine/client';
import type { Storage } from './storage';

/** The two things with side effects that screens use. Tests pass in-memory versions. */
export interface Services {
  storage: Storage;
  engine: Engine;
  /** Loads the bundled sample chat as text. */
  loadSample: () => Promise<string>;
}

const Context = createContext<Services | null>(null);

export function ServicesProvider({ services, children }: { services: Services; children: ReactNode }) {
  return <Context.Provider value={services}>{children}</Context.Provider>;
}

export function useServices(): Services {
  const value = useContext(Context);
  if (!value) throw new Error('useServices() needs a <ServicesProvider> above it');
  return value;
}
