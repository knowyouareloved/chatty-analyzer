// Which narrators a run measures, decided by the environment:
//
//   (nothing set)                 the local fake narrator, in every mode
//   RUMU_EVAL_API=http://…        a backend at that address (the Worker or the dev server)
//   RUMU_EVAL_MODES=ok,slow,…     with RUMU_EVAL_API: one run per dev-server mode
//   RUMU_EVAL_NAME=prompt-v2      with RUMU_EVAL_API: the name of the run (and of its file)
import { FAKE_MODES, fakeAnswer, fakeNarrator } from './fake';
import { httpNarrator } from './http';
import { requestFor } from './requests';
import type { NarratorUnderTest } from './run';

export function fakeNarrators(): NarratorUnderTest[] {
  return FAKE_MODES.map((mode) => ({ name: `fake:${mode}`, narrate: fakeNarrator(mode), spoiled: (c) => fakeAnswer(requestFor(c), mode).spoiled }));
}

export function narratorsFromEnv(env: Record<string, string | undefined>): NarratorUnderTest[] {
  const api = env.RUMU_EVAL_API?.trim();
  if (!api) return fakeNarrators();
  const name = env.RUMU_EVAL_NAME?.trim() || 'backend';
  const modes = (env.RUMU_EVAL_MODES ?? '').split(',').map((m) => m.trim()).filter(Boolean);
  if (modes.length === 0) return [{ name, narrate: httpNarrator(api) }];
  return modes.map((mode) => ({ name: `${name}:${mode}`, narrate: httpNarrator(api, { mode }) }));
}

/** The file a run is written to: eval/results/<name>.json, with a name safe on every system. */
export const resultFile = (narrator: string): string => `${narrator.replace(/[^a-zA-Z0-9._-]+/g, '-')}.json`;
