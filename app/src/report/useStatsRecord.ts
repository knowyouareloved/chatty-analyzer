import { useEffect, useState } from 'react';
import { useServices } from '../services';
import type { StatsRecord } from '../storage';

export type LoadedStats = { state: 'loading' } | { state: 'ready'; record: StatsRecord } | { state: 'missing' };

/** The stored numbers of a chat: loading, there, or not there (never computed, or unreadable). */
export function useStatsRecord(chatId: string): LoadedStats {
  const { storage } = useServices();
  const [loaded, setLoaded] = useState<LoadedStats>({ state: 'loading' });

  useEffect(() => {
    let alive = true;
    setLoaded({ state: 'loading' });
    storage
      .getStats(chatId)
      .then((record) => {
        if (alive) setLoaded(record ? { state: 'ready', record } : { state: 'missing' });
      })
      .catch(() => {
        if (alive) setLoaded({ state: 'missing' });
      });
    return () => {
      alive = false;
    };
  }, [storage, chatId]);

  return loaded;
}
