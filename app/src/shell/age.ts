import type { Settings } from '../storage';

/** The youngest age RUMU is for. The words that state it are in PRODUCT.md (age.*,
 *  settings.age); a test holds the two together. */
export const MIN_AGE = 18;

/** Has this person confirmed an age that is still enough? */
export function oldEnough(settings: Settings): boolean {
  return (settings.ageConfirmed?.age ?? 0) >= MIN_AGE;
}
