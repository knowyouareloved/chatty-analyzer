import { useEffect, useState } from 'react';
import type { I18n, Key } from '../i18n';

/** Whole minutes still to wait before trying again, rounded up; 0 when no wait (is left). */
export function minutesLeft(failedAt: number, retryAfterS: number | undefined, now: number): number {
  if (!retryAfterS) return 0;
  const left = failedAt + retryAfterS * 1000 - now;
  return left > 0 ? Math.ceil(left / 60_000) : 0;
}

/** The same, counted down while the screen is open. Nothing is ever retried by itself. */
export function useWait(failedAt: number, retryAfterS: number | undefined): number {
  const [now, setNow] = useState(() => Date.now());
  const wait = minutesLeft(failedAt, retryAfterS, now);
  useEffect(() => {
    if (wait === 0) return;
    const timer = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(timer);
  }, [wait]);
  return wait;
}

/** The wait in words: minutes, and from two hours on hours. */
export function waitWords(minutes: number, { t, f }: Pick<I18n, 't' | 'f'>): string {
  if (minutes === 1) return t('narr.err.retry_in.one');
  if (minutes < 120) return t('narr.err.retry_in', { n: f.int(minutes) });
  return t('narr.err.retry_in.hours', { n: f.int(Math.ceil(minutes / 60)) });
}

/** "Too many in a short time" is not true of someone whose share of the day is used up. */
export const DAY_WORDS: { title: Key; body: Key } = { title: 'narr.err.rate_limited.day.title', body: 'narr.err.rate_limited.day.body' };
