import type { Evidence, ReplyRejectReason, StopReason, Vibe } from '../core';
import type { Formatters, Key, Params } from '../i18n';
import { DAY_WORDS } from '../narrator/useWait';
import { isolate } from '../overview/chatNames';
import type { ReplyFailure } from './desk';

// From what the core says to the words PRODUCT.md section 9 has for it. The core's names use
// hyphens; keys use underscores.

export const VIBE_WORDS: Record<Vibe, { title: Key; meta: Key }> = {
  usual: { title: 'reply.vibe.usual', meta: 'reply.vibe.usual.meta' },
  playful: { title: 'reply.vibe.playful', meta: 'reply.vibe.playful.meta' },
  warm: { title: 'reply.vibe.warm', meta: 'reply.vibe.warm.meta' },
  direct: { title: 'reply.vibe.direct', meta: 'reply.vibe.direct.meta' },
};
/** "Like me" would not be true for someone whose messages RUMU has never seen. */
export const PLAIN_WORDS: { title: Key; meta: Key } = { title: 'reply.vibe.plain', meta: 'reply.vibe.plain.meta' };

export function vibeWords(vibe: Vibe, hasStyle: boolean): { title: Key; meta: Key } {
  return vibe === 'usual' && !hasStyle ? PLAIN_WORDS : VIBE_WORDS[vibe];
}

export const STOP_WORDS: Record<StopReason, { title: Key; body: Key; todo: readonly Key[] }> = {
  crisis: { title: 'reply.stop.crisis.title', body: 'reply.stop.crisis.body', todo: ['reply.stop.crisis.do1', 'reply.stop.crisis.do2'] },
  danger: { title: 'reply.stop.danger.title', body: 'reply.stop.danger.body', todo: ['reply.stop.danger.do1', 'reply.stop.danger.do2', 'reply.stop.danger.do3'] },
  minor: { title: 'reply.stop.minor.title', body: 'reply.stop.minor.body', todo: ['reply.stop.minor.do1', 'reply.stop.minor.do2'] },
  'said-no': { title: 'reply.stop.said_no.title', body: 'reply.stop.said_no.body', todo: ['reply.stop.said_no.do1', 'reply.stop.said_no.do2', 'reply.stop.said_no.do3'] },
  uncomfortable: { title: 'reply.stop.uncomfortable.title', body: 'reply.stop.uncomfortable.body', todo: ['reply.stop.uncomfortable.do1', 'reply.stop.uncomfortable.do2'] },
  'needs-space': { title: 'reply.stop.needs_space.title', body: 'reply.stop.needs_space.body', todo: ['reply.stop.needs_space.do1', 'reply.stop.needs_space.do2'] },
  'not-sober': { title: 'reply.stop.not_sober.title', body: 'reply.stop.not_sober.body', todo: ['reply.stop.not_sober.do1', 'reply.stop.not_sober.do2', 'reply.stop.not_sober.do3'] },
  pressure: { title: 'reply.stop.pressure.title', body: 'reply.stop.pressure.body', todo: ['reply.stop.pressure.do1', 'reply.stop.pressure.do2'] },
  silence: { title: 'reply.stop.silence.title', body: 'reply.stop.silence.body', todo: ['reply.stop.silence.do1', 'reply.stop.silence.do2'] },
  fading: { title: 'reply.stop.fading.title', body: 'reply.stop.fading.body', todo: ['reply.stop.fading.do1', 'reply.stop.fading.do2'] },
};

export const REJECT_WORDS: Record<ReplyRejectReason, Key> = {
  shape: 'reply.reject.shape',
  basis: 'reply.reject.basis',
  language: 'reply.reject.language',
  private: 'reply.reject.private',
  tactic: 'reply.reject.tactic',
  number: 'reply.reject.number',
  invented: 'reply.reject.invented',
  claim: 'reply.reject.claim',
  style: 'reply.reject.style',
  duplicate: 'reply.reject.duplicate',
};

/** The report's words say "report" in some places; the reply helper has its own there. */
export const FAILURE_WORDS: Record<ReplyFailure, { title: Key; body: Key }> = {
  bad_request: { title: 'narr.err.bad_request.title', body: 'narr.err.bad_request.body' },
  too_large: { title: 'reply.err.too_large.title', body: 'reply.err.too_large.body' },
  rate_limited: { title: 'narr.err.rate_limited.title', body: 'narr.err.rate_limited.body' },
  budget_exhausted: { title: 'reply.err.budget_exhausted.title', body: 'reply.err.budget_exhausted.body' },
  upstream_failed: { title: 'reply.err.upstream_failed.title', body: 'narr.err.upstream_failed.body' },
  refused: { title: 'reply.err.refused.title', body: 'reply.err.refused.body' },
  origin_not_allowed: { title: 'narr.err.origin_not_allowed.title', body: 'narr.err.origin_not_allowed.body' },
  network: { title: 'narr.err.network.title', body: 'narr.err.network.body' },
  timeout: { title: 'reply.err.timeout.title', body: 'reply.err.timeout.body' },
  unreadable: { title: 'narr.err.unreadable.title', body: 'narr.err.unreadable.body' },
  nothing_left: { title: 'reply.options.none.title', body: 'reply.options.none.body' },
};

export function failureWords(failure: { code: ReplyFailure; scope?: 'hour' | 'day' }): { title: Key; body: Key } {
  return failure.scope === 'day' ? DAY_WORDS : FAILURE_WORDS[failure.code];
}

/** The words for each serious topic, shared with the safety card. A test holds this against the
 *  core's own list: a topic without words here would be sent and not said. */
export const TOPIC_WORDS: Record<string, Key> = {
  consent: 'safety.flag.consent',
  sexual_health: 'safety.flag.sexual_health',
  gambling_money: 'safety.flag.gambling_money',
  substances: 'safety.flag.substances',
  control: 'safety.flag.control',
  crisis: 'safety.flag.crisis',
  loss: 'safety.flag.loss',
};

/** One counted observation as its sentence: both counts, no cause. */
export function evidenceSentence(e: Evidence, name: string, f: Formatters): { key: Key; params: Params } {
  return {
    key: `reply.ev.${e.claim.replaceAll('-', '_')}` as Key,
    params: {
      name: isolate(name),
      n: f.int(e.n),
      of: f.int(e.of),
      ...(e.rest ? { m: f.int(e.rest.n), base: f.int(e.rest.of) } : {}),
      ...(e.minutes === undefined ? {} : { minutes: f.int(e.minutes) }),
    },
  };
}
