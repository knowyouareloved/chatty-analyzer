// The Worker's limits must leave room for the largest request the core can build, and the
// default settings must leave room for its cost.
import { HARD_MAX_CHARS, HARD_MAX_EXCERPTS, EXCERPT_MAX_CHARS } from '@rumu/core';
import { expect, it } from 'vitest';
import { readConfig } from '../src/config.ts';
import { worstCost } from '../src/cost.ts';
import { PREPARE } from '../src/jobs.ts';
import { buildModelCall } from '../src/upstream.ts';
import { LIMITS } from '../src/validate.ts';
import { CHATS, requestFor } from './helpers/chats.ts';
import { settings } from './helpers/env.ts';

const bytes = (text: string) => new TextEncoder().encode(text).length;

it("accepts the core's hardest limits", () => {
  expect(HARD_MAX_EXCERPTS).toBeLessThanOrEqual(LIMITS.excerpts);
  expect(EXCERPT_MAX_CHARS * 2).toBeLessThanOrEqual(LIMITS.excerptChars); // the core counts code points
  // Excerpts of three-byte Japanese at the hard limit, beside the largest stats we have.
  const stats = Math.max(...CHATS.map((c) => bytes(JSON.stringify(requestFor(c, 'ja').stats))));
  const envelope = HARD_MAX_EXCERPTS * 100;
  expect(HARD_MAX_CHARS * 3 + envelope + 3 * stats).toBeLessThan(LIMITS.bodyBytes);
});

it('a normal request fits several times into the default daily budget', () => {
  const config = readConfig(settings());
  for (const chat of CHATS) {
    const worst = worstCost(buildModelCall(PREPARE.narrative(requestFor(chat, 'ja')).question, config.jobs.narrative.maxOutputTokens, config), config);
    expect(worst * 4, chat).toBeLessThan(config.budgetMicroUsd);
  }
});
