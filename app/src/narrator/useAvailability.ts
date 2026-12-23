import { useCallback, useEffect, useState } from 'react';
import { useServices } from '../services';
import type { Features } from './client';

/** Why something the backend does cannot be offered right now, or that it can.
 *  unset: this build has no backend. offline: this device has no connection. down: the backend
 *  does not answer, or its owner has switched this feature off. */
export type Availability = 'checking' | 'ready' | 'unset' | 'offline' | 'down';

export const online = () => typeof navigator === 'undefined' || navigator.onLine !== false;

/**
 * Whether the backend can be asked for `feature`. This is the only place the health check is
 * made, and only when `enabled`: it runs on a screen that is offering the feature, never on the
 * overview. The check carries nothing about any chat.
 */
export function useAvailability(feature: keyof Features, enabled: boolean): { availability: Availability; check: () => void } {
  const { narrator } = useServices();
  const [availability, setAvailability] = useState<Availability>(narrator ? 'checking' : 'unset');
  const [round, setRound] = useState(0);
  const check = useCallback(() => setRound((n) => n + 1), []);

  useEffect(() => {
    if (!narrator) {
      setAvailability('unset');
      return;
    }
    if (!enabled) return;
    if (!online()) {
      setAvailability('offline');
      return;
    }
    const stop = new AbortController();
    let alive = true;
    setAvailability('checking');
    void narrator.health(stop.signal).then((features) => {
      if (alive) setAvailability(features?.[feature] ? 'ready' : online() ? 'down' : 'offline');
    });
    return () => {
      alive = false;
      stop.abort();
    };
  }, [narrator, feature, enabled, round]);

  // Going offline or coming back changes the answer without anyone pressing "check again".
  useEffect(() => {
    if (!narrator || !enabled) return;
    window.addEventListener('online', check);
    window.addEventListener('offline', check);
    return () => {
      window.removeEventListener('online', check);
      window.removeEventListener('offline', check);
    };
  }, [narrator, enabled, check]);

  return { availability, check };
}
