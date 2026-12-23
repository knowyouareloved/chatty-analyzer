// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { Situation } from '../core';
import { createHeld, sameWords, type HeldStop } from './held';

const found = (reason: Situation['reason'], where: Situation['where']): HeldStop => ({ by: 'device', situation: { stop: true, reason, where, care: [] } });
const model: HeldStop = { by: 'model', reason: 'said-no' };
const ask = (text: string, chatId: string | null = null, hasBefore = false) => ({ text, chatId, hasBefore });

describe('a stop that stands', () => {
  it('is known again whatever the spaces, capitals and signs, and not for other words', () => {
    expect(sameWords(' Are you free?? ')).toBe(sameWords('are  you free'));
    expect(sameWords('👍')).toBe('👍');
    const held = createHeld();
    held.remember('Are you free?', 'a', model);
    expect(held.find(ask('are you free', 'a'))).toBe(model);
    expect(held.find(ask('are you busy', 'a'))).toBeNull();
  });

  it('found in a chat: taking the chat away does not lift it, another person is judged alone', () => {
    const held = createHeld();
    const no = found('said-no', 'chat');
    held.remember('hey', 'a', no);
    expect(held.find(ask('hey', null))).toBe(no);
    expect(held.find(ask('hey', 'b'))).toBeNull();
  });

  it('found in the same chat before, and not any more: the chat changed, so it is over', () => {
    const held = createHeld();
    held.remember('hey', 'a', found('minor', 'chat'));
    expect(held.find(ask('hey', 'a'))).toBeNull();
    expect(held.find(ask('hey', null))).toBeNull();
  });

  it('found in the lines before: taking them away does not lift it, correcting them does', () => {
    const held = createHeld();
    const no = found('said-no', 'before');
    held.remember('ok', null, no);
    expect(held.find(ask('ok', null, false))).toBe(no);
    expect(held.find(ask('ok', null, true))).toBeNull();
  });

  it('in the message or the note it is found again by itself, so nothing is held', () => {
    const held = createHeld();
    held.remember('stop texting me', null, found('said-no', 'incoming'));
    held.remember('hey', null, found('not-sober', 'note'));
    expect(held.find(ask('stop texting me'))).toBeNull();
    expect(held.find(ask('hey'))).toBeNull();
  });

  it('someone under 18: every message, until the field was emptied AND it is someone else', () => {
    const held = createHeld();
    const minor = found('minor', 'chat');
    held.remember('im 15 btw', 'a', minor);
    expect(held.find(ask('what music do you like'))).toBe(minor);
    expect(held.find(ask('what music do you like', 'b'))).toBe(minor);
    held.emptied();
    expect(held.find(ask('something else', 'b'))).toBeNull();
  });

  it('someone under 18, seen in a message to a stored chat: that chat stays shut', () => {
    const held = createHeld();
    const minor = found('minor', 'incoming');
    held.remember('im 15 btw', 'a', minor);
    held.emptied();
    expect(held.find(ask('hi', 'a'))).toBe(minor);
  });

  it('someone under 18 and no stored chat: an emptied field is a new start', () => {
    const held = createHeld();
    held.remember('im 15 btw', null, found('minor', 'incoming'));
    expect(held.find(ask('hi'))).not.toBeNull();
    held.emptied();
    expect(held.find(ask('hi'))).toBeNull();
  });

  it('goes with the chat it was read in, and with everything', () => {
    const held = createHeld();
    held.remember('x', 'a', found('minor', 'chat'));
    held.remember('y', 'b', model);
    held.forget('a');
    expect(held.find(ask('x'))).toBeNull();
    expect(held.find(ask('y'))).toBe(model);
    held.forget();
    expect(held.find(ask('y'))).toBeNull();
  });
});
