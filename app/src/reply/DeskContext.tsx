import { createContext, useContext, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { useServices } from '../services';
import { createDesk, type Desk, type DeskState } from './desk';

const Context = createContext<Desk | null>(null);

/** One desk for the whole app, so the draft and a request on its way survive changing screens. */
export function DeskProvider({ children }: { children: ReactNode }) {
  const { narrator, storage, engine } = useServices();
  const desk = useMemo(() => createDesk({ narrator, storage, engine }), [narrator, storage, engine]);
  return <Context.Provider value={desk}>{children}</Context.Provider>;
}

export function useDesk(): Desk {
  const value = useContext(Context);
  if (!value) throw new Error('useDesk() needs a <DeskProvider> above it');
  return value;
}

export function useDeskState(): DeskState {
  const desk = useDesk();
  return useSyncExternalStore(desk.subscribe, desk.get, desk.get);
}
