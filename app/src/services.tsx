import { createContext, useContext, type ReactNode } from 'react';
import type { CopyFile } from './copy/save';
import type { Engine } from './engine/client';
import type { Narrator } from './narrator/client';
import type { Shell } from './native/shell';
import type { Storage } from './storage';

/** The things with side effects that screens use. Tests pass in-memory versions. */
export interface Services {
  storage: Storage;
  engine: Engine;
  /** Loads the bundled sample chat as text. */
  loadSample: () => Promise<string>;
  /** Hand a finished file to the user. False when they decided not to keep it. */
  saveFile: (file: CopyFile) => Promise<boolean>;
  /** The narrator backend, or null when this build has none configured. Null means the
   *  narrative is shown as unavailable and there is nothing that could send a request. */
  narrator: Narrator | null;
  /** The iOS app around the page; in a browser it is there and does nothing. */
  shell: Shell;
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
