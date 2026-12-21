// SentStats: the part of the statistics that leaves the device with a narrative request.
import type { Who } from './stats';

/** Filled in by buildSentStats. */
export interface SentStats {
  /** Which of A and B is the reader. */
  who: Record<Who, 'you' | 'them'>;
}
