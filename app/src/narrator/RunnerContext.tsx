import { createContext, useContext, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { useServices } from '../services';
import { createRunner, type Runner, type RunState } from './runner';

const Context = createContext<Runner | null>(null);

/**
 * One runner for the whole app, so a report that is being written survives leaving its
 * screen. There is none when the build has no narrator backend: nothing can be started.
 */
export function RunnerProvider({ children }: { children: ReactNode }) {
  const { narrator, storage } = useServices();
  const runner = useMemo(() => (narrator ? createRunner({ narrator, storage }) : null), [narrator, storage]);
  return <Context.Provider value={runner}>{children}</Context.Provider>;
}

/** The runner, or null when no narrator is configured. */
export function useRunner(): Runner | null {
  return useContext(Context);
}

const IDLE: RunState = { state: 'idle' };
const never = () => () => undefined;

/** Where the writing of a chat's report stands right now; re-renders when that changes. */
export function useRunState(chatId: string): RunState {
  const runner = useRunner();
  return useSyncExternalStore(
    runner ? runner.subscribe : never,
    () => (runner ? runner.get(chatId) : IDLE),
    () => IDLE,
  );
}
