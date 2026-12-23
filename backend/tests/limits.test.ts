// The Worker's limits must leave room for the largest request the core can build, and the
// default settings must leave room for its cost.
import { EXCERPT_MAX_CHARS, HARD_MAX_CHARS, HARD_MAX_EXCERPTS } from '@rumu/core';
import { expect, it } from 'vitest';
import { readConfig } from '../src/config.ts';
import { costOf } from '../src/cost.ts';
import { PREPARE } from '../src/jobs.ts';
import type { JobName } from '../src/endpoints.ts';
import { buildModelCall } from '../src/upstream.ts';
import { LIMITS } from '../src/validate.ts';
import { CHATS, requestFor } from './helpers/chats.ts';
import { settings } from './helpers/env.ts';
import { png, screenshotRequest } from './helpers/images.ts';
import { SAMPLES } from './helpers/jobs.ts';

const bytes = (text: string) => new TextEncoder().encode(text).length;

it("accepts the core's hardest limits", () => {
  expect(HARD_MAX_EXCERPTS).toBeLessThanOrEqual(LIMITS.excerpts);
  expect(EXCERPT_MAX_CHARS * 2).toBeLessThanOrEqual(LIMITS.excerptChars); // the core counts code points
  // Excerpts of three-byte Japanese at the hard limit, beside the largest stats we have.
  const stats = Math.max(...CHATS.map((c) => bytes(JSON.stringify(requestFor(c, 'ja').stats))));
  const envelope = HARD_MAX_EXCERPTS * 100;
  expect(HARD_MAX_CHARS * 3 + envelope + 3 * stats).toBeLessThan(LIMITS.bodyBytes);
});

const config = readConfig(settings());
/** The money set aside for one request. */
const worst = (job: JobName, body: unknown) => costOf(buildModelCall(PREPARE[job](body).question, config.jobs[job].maxOutputTokens, config).atMost, config);

it('a normal request fits several times into the default daily budget', () => {
  for (const chat of CHATS) expect(worst('narrative', requestFor(chat, 'ja')) * 4, chat).toBeLessThan(config.budgetMicroUsd);
  expect(worst('replies', SAMPLES.replies.body()) * 10).toBeLessThan(config.budgetMicroUsd);
});

it('the largest screenshot is set aside by its pixels: a few cents, not dollars', () => {
  expect(worst('screenshot', screenshotRequest(png(2000, 2000), 'image/png')) * 10).toBeLessThan(config.budgetMicroUsd);
});
