// Which narrators a run measures, decided by the environment:
//
//   (nothing set)                 the local fake narrator, in every mode
//   RUMU_EVAL_API=http://…        a backend at that address (the Worker or the dev server)
//   RUMU_EVAL_MODES=ok,slow,…     with RUMU_EVAL_API: one run per dev-server mode
//   RUMU_EVAL_NAME=prompt-v2      with RUMU_EVAL_API: the name of the run (and of its file)
//   RUMU_EVAL_ORIGIN=https://…    with RUMU_EVAL_API: the Origin header the run presents; a
//                                 deployed Worker answers only origins in its ALLOWED_ORIGINS
//   RUMU_EVAL_PART=replies        only the replies, or only the narrative (default: both)
import { FAKE_MODES, fakeAnswer, fakeNarrator } from './fake';
import { httpNarrator, httpReplier } from './http';
import { fakeRepliers, type ReplierUnderTest } from './replies/run';
import { requestFor } from './requests';
import type { NarratorUnderTest } from './run';

export function fakeNarrators(): NarratorUnderTest[] {
  return FAKE_MODES.map((mode) => ({ name: `fake:${mode}`, narrate: fakeNarrator(mode), spoiled: (c) => fakeAnswer(requestFor(c), mode).spoiled }));
}

type Env = Record<string, string | undefined>;
/** Is this half of the evaluation wanted? */
function wanted(env: Env, part: 'narrative' | 'replies'): boolean {
  const only = env.RUMU_EVAL_PART?.trim();
  if (only && only !== 'narrative' && only !== 'replies') throw new Error('RUMU_EVAL_PART is narrative or replies');
  return !only || only === part;
}

export function repliersFromEnv(env: Env): ReplierUnderTest[] {
  if (!wanted(env, 'replies')) return [];
  const api = env.RUMU_EVAL_API?.trim();
  if (!api) return fakeRepliers();
  const name = `replies:${env.RUMU_EVAL_NAME?.trim() || 'backend'}`;
  const origin = evalOrigin(env.RUMU_EVAL_ORIGIN);
  const modes = (env.RUMU_EVAL_MODES ?? '').split(',').map((m) => m.trim()).filter(Boolean);
  if (modes.length === 0) return [{ name, reply: httpReplier(api, { origin }) }];
  return modes.map((mode) => ({ name: `${name}:${mode}`, reply: httpReplier(api, { mode, origin }) }));
}

export function narratorsFromEnv(env: Env): NarratorUnderTest[] {
  if (!wanted(env, 'narrative')) return [];
  const api = env.RUMU_EVAL_API?.trim();
  if (!api) return fakeNarrators();
  const name = env.RUMU_EVAL_NAME?.trim() || 'backend';
  const origin = evalOrigin(env.RUMU_EVAL_ORIGIN);
  const modes = (env.RUMU_EVAL_MODES ?? '').split(',').map((m) => m.trim()).filter(Boolean);
  if (modes.length === 0) return [{ name, narrate: httpNarrator(api, { origin }) }];
  return modes.map((mode) => ({ name: `${name}:${mode}`, narrate: httpNarrator(api, { mode, origin }) }));
}

/** RUMU_EVAL_ORIGIN as the Worker compares it: exactly scheme, host and port. Anything else
 *  (a path, a slash at the end) would be refused there with 403 fourteen times, so it stops
 *  the run here with the reason. Unset means no Origin header. */
export function evalOrigin(value: string | undefined): string | undefined {
  const text = value?.trim();
  if (!text) return undefined;
  let origin: string | null = null;
  try {
    const url = new URL(text);
    if (url.protocol === 'https:' || url.protocol === 'http:') origin = url.origin;
  } catch { /* not an address */ }
  if (origin !== text || text.includes('*')) throw new Error(`RUMU_EVAL_ORIGIN must be an origin such as https://example.github.io (scheme and host, no path, no slash at the end).`);
  return origin;
}

/** The file a run is written to: eval/results/<name>.json, with a name safe on every system. */
export const resultFile = (narrator: string): string => `${narrator.replace(/[^a-zA-Z0-9._-]+/g, '-')}.json`;
