import { useEffect, useState } from 'react';
import { useServices } from '../services';
import type { Services } from '../services';
import type { StatsRecord } from '../storage';

/**
 * Stats stored by an earlier version of the app lack the core's derived numbers (weekdays by
 * person, the list of silences). Count the chat again from its stored messages, once, and
 * keep the result. If that is not possible the older record is still good for everything else.
 */
export async function withDerived(services: Pick<Services, 'storage' | 'engine'>, record: StatsRecord): Promise<StatsRecord> {
  if (record.stats.derived !== undefined) return record;
  try {
    const messages = await services.storage.getMessages(record.chatId);
    if (!messages) return record;
    const { stats, flags } = await services.engine.analyze(messages, record.me);
    const fresh: StatsRecord = { ...record, stats, flags, computedAt: Date.now() };
    await services.storage.saveStats(fresh);
    return fresh;
  } catch {
    return record;
  }
}

export type LoadedStats = { state: 'loading' } | { state: 'ready'; record: StatsRecord } | { state: 'missing' };

/** The stored numbers of a chat: loading, there, or not there (never computed, or unreadable). */
export function useStatsRecord(chatId: string): LoadedStats {
  const services = useServices();
  const { storage } = services;
  const [loaded, setLoaded] = useState<LoadedStats>({ state: 'loading' });

  useEffect(() => {
    let alive = true;
    setLoaded({ state: 'loading' });
    storage
      .getStats(chatId)
      .then((record) => (record ? withDerived(services, record) : undefined))
      .then((record) => {
        if (alive) setLoaded(record ? { state: 'ready', record } : { state: 'missing' });
      })
      .catch(() => {
        if (alive) setLoaded({ state: 'missing' });
      });
    return () => {
      alive = false;
    };
  }, [services, storage, chatId]);

  return loaded;
}
