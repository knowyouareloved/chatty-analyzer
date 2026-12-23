import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MODEL_STOPS, STOP_REASONS, type StopReason } from '../core';
import { NarratorError, SERVER_ERROR_CODES } from '../narrator/client';
import type { ReplyFailure } from '../reply/desk';
import { agreed, asked, goodAnswer, MESSAGE, preparedFixture, scene, stopped, type SceneOptions } from '../reply/scene.test-util';
import { FAILURE_WORDS, STOP_WORDS } from '../reply/words';
import { StopCoach } from '../reply/StopCoach';
import { LANGUAGES } from '../i18n';
import { replyOptions } from '../storage/fixtures.test-util';
import { renderScreen, words } from '../test/app';
import { click, settle } from '../test/render';
import { alreadyShown, ReplyOptions } from './ReplyOptions';

const t = words();
beforeEach(() => window.history.replaceState(null, '', '#/reply/options'));
afterEach(() => vi.unstubAllGlobals());

const open = (options: SceneOptions = {}) => scene(<ReplyOptions />, { first: agreed, ...options });
const button = (c: HTMLElement, label: string) => Array.from(c.querySelectorAll('button')).find((b) => b.textContent === label);

describe('three drafts', () => {
  it('shows each with its reason, under their message', async () => {
    const s = await open();
    expect(s.container.querySelector('h1')!.textContent).toBe(t('reply.options.title'));
    expect(s.container.querySelector('[data-to] .msg__text')!.textContent).toBe(MESSAGE);
    expect(Array.from(s.container.querySelectorAll('.draft__text')).map((p) => p.textContent).sort()).toEqual(replyOptions().map((o) => o.text).sort());
    expect(s.container.querySelectorAll('.draft__why')).toHaveLength(3);
    // The coach misses many a no, and so does the AI: that is said wherever there are drafts.
    expect(s.container.textContent).toContain(t('reply.options.miss'));
  });

  it('looks up what a draft rests on in the request, and shows the earlier moment itself', async () => {
    const s = await open();
    const first = Array.from(s.container.querySelectorAll('.draft')).find((d) => d.textContent!.includes('late pasta'))!;
    const moment = first.querySelector('[data-basis="moment"]')!;
    expect(moment.textContent).toContain('free tomorrow?');
    expect(moment.textContent).toContain('yes after 7. pasta?');
    expect(first.querySelector('[data-basis="note"]')!.textContent).toContain('i work until 9 on friday');
  });

  it('copies one draft and says so; says what to do when the browser refuses', async () => {
    const copied: string[] = [];
    vi.stubGlobal('navigator', { ...navigator, onLine: true, clipboard: { writeText: async (text: string) => void copied.push(text) } });
    const s = await open();
    const draft = s.container.querySelector('.draft')!;
    click(draft.querySelector('.btn'));
    await settle();
    expect(copied).toEqual([draft.querySelector('.draft__text')!.textContent]);
    expect((await s.services.storage.listReplies())[0]!.copied).toEqual(copied);
    expect(draft.querySelector('[role="status"]')!.textContent).toContain(t('reply.options.copied'));
    vi.stubGlobal('navigator', { ...navigator, onLine: true, clipboard: { writeText: async () => Promise.reject(new Error('denied')) } });
    click(draft.querySelector('.btn'));
    await settle();
    expect(draft.querySelector('[role="status"]')!.textContent).toContain(t('reply.options.copy.fail'));
  });

  it('keeps a thumb on the device, changes it, and takes it back', async () => {
    const s = await open();
    const draft = () => s.container.querySelector('.draft')!;
    const [up, down] = [0, 1].map((i) => () => draft().querySelectorAll('.toggle')[i]!);
    const kept = async () => (await s.services.storage.listReplies())[0]!.feedback.map((f) => f.up);
    click(up!());
    await settle();
    expect(up!().getAttribute('aria-pressed')).toBe('true');
    expect(await kept()).toEqual([true]);
    click(down!());
    await settle();
    expect([up!(), down!()].map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
    expect(await kept()).toEqual([false]);
    click(down!());
    await settle();
    expect(await kept()).toEqual([]);
    expect(s.narrator.replyBodies).toHaveLength(1);
  });

  it('says what was sent, from the stored request, with all of it one press away', async () => {
    const s = await open();
    const sent = s.container.querySelector('[data-sent-moments]')!;
    expect(sent.getAttribute('data-sent-moments')).toBe('2');
    expect(sent.querySelector('summary')!.textContent).toContain(t('reply.went.moments', { n: '2' }));
    expect(JSON.parse(sent.querySelector('pre.raw')!.textContent!)).toEqual(JSON.parse(s.narrator.replyBodies[0]!));
    // It is a record, not a form: nothing here can be switched.
    expect(sent.querySelector('input')).toBeNull();
  });

  it('counts what was held back, says why, and never shows it', async () => {
    const answer = goodAnswer();
    const set = answer.replies as { options: { text: string; basis: unknown[] }[] };
    set.options[1] = { ...set.options[1]!, text: 'my brother is a pilot, see http://x.example', basis: [] };
    const s = await open({ answer: async () => answer });
    expect(s.container.querySelectorAll('.draft')).toHaveLength(2);
    expect(s.container.querySelector('h1')!.textContent).toBe(t('reply.options.title.two'));
    expect(s.container.textContent).toContain(t('reply.options.withheld.one'));
    expect(s.container.querySelectorAll('[data-reason]')).toHaveLength(1);
    expect(s.container.textContent).not.toContain('pilot');
  });

  it('shows them even when they could not be kept, and says so', async () => {
    const s = await scene(<ReplyOptions />, {
      break: (storage) => {
        storage.saveReply = async () => Promise.reject(new DOMException('full', 'QuotaExceededError'));
      },
      first: agreed,
    });
    expect(s.container.querySelectorAll('.draft')).toHaveLength(3);
    expect(s.container.querySelector('.banner--bad')!.textContent).toContain(t('reply.err.not_saved.title'));
  });
});

describe('trying again', () => {
  it('sends the same content with the new tone, once, and names the drafts to stay clear of', async () => {
    const s = await open({ prepared: (input) => preparedFixture({}, { vibe: input.vibe as never, ...(input.avoid ? { avoid: input.avoid as string[] } : {}) }) });
    click(s.container.querySelectorAll('.tones input')[1]!);
    click(button(s.container, t('reply.options.again'))!);
    await settle();
    expect(s.narrator.replyBodies).toHaveLength(2);
    const [first, second] = s.narrator.replyBodies.map((b) => JSON.parse(b) as Record<string, unknown>);
    expect(second!.vibe).toBe('playful');
    expect((second!.avoid as string[]).sort()).toEqual(replyOptions().map((o) => o.text).sort());
    const { vibe: _a, avoid: _b, ...rest } = second!;
    const { vibe: _c, ...same } = first!;
    expect(rest).toEqual(same);
    expect(window.location.hash).toBe('#/reply/options');
  });

  it('goes back through the preview when the content would be different now', async () => {
    let n = 0;
    const s = await open({ prepared: () => preparedFixture({}, n++ === 0 ? {} : { before: [{ sender: 'them', text: 'something new' }] }) });
    click(button(s.container, t('reply.options.again'))!);
    await settle();
    expect(s.narrator.replyBodies).toHaveLength(1);
    expect(window.location.hash).toBe('#/reply/send');
  });

  it('keeps the latest drafts that fit', () => {
    const record = { request: { avoid: ['a', 'b', 'c', 'd', 'e'] }, options: [{ text: 'x' }, { text: 'y' }, { text: 'z' }] };
    expect(alreadyShown({ state: 'done', kept: true, record: record as never })).toEqual(['c', 'd', 'e', 'x', 'y', 'z']);
  });
});

describe('when it does not work', () => {
  it.each([...SERVER_ERROR_CODES, 'network', 'timeout', 'unreadable'] as const)('%s: says what happened, and offers to try again only where that can help', async (code) => {
    const s = await open({ answer: async () => Promise.reject(new NarratorError(code)) });
    expect(s.container.querySelector('h1')!.textContent).toBe(t(FAILURE_WORDS[code].title));
    expect(s.container.querySelector(`[data-error="${code}"]`)!.textContent).toBe(t(FAILURE_WORDS[code].body));
    const hopeless: readonly ReplyFailure[] = ['too_large', 'refused', 'origin_not_allowed', 'bad_request'];
    expect(button(s.container, t('narr.err.retry')) === undefined).toBe(hopeless.includes(code));
    expect(s.container.querySelector('.draft')).toBeNull();
  });

  it('holds the button while the service asked to wait', async () => {
    const s = await open({ answer: async () => Promise.reject(new NarratorError('rate_limited', 90)) });
    expect(button(s.container, t('narr.err.retry'))!.disabled).toBe(true);
    expect(s.container.querySelector('#retry-wait')!.textContent).toBe(t('narr.err.retry_in', { n: '2' }));
  });

  it('says when it is the day that is used up, and counts the wait in hours', async () => {
    const s = await open({ answer: async () => Promise.reject(new NarratorError('rate_limited', 5 * 3600 + 60, 'day')) });
    expect(s.container.querySelector('h1')!.textContent).toBe(t('narr.err.rate_limited.day.title'));
    expect(s.container.querySelector('#retry-wait')!.textContent).toBe(t('narr.err.retry_in.hours', { n: '6' }));
  });

  it('a retry sends the very same text', async () => {
    let n = 0;
    const s = await open({ answer: async () => (n++ === 0 ? Promise.reject(new NarratorError('network')) : goodAnswer()) });
    click(button(s.container, t('narr.err.retry'))!);
    await settle();
    expect(s.narrator.replyBodies).toHaveLength(2);
    expect(s.narrator.replyBodies[1]).toBe(s.narrator.replyBodies[0]);
    expect(s.container.querySelectorAll('.draft')).toHaveLength(3);
  });

  it('a set in which nothing held is an error with its reasons', async () => {
    const s = await open({ answer: async () => ({ replies: { v: 1, lang: 'en', stop: 'none', options: [] }, model: 'm' }) });
    expect(s.container.querySelector('h1')!.textContent).toBe(t('reply.options.none.title'));
    expect(s.container.querySelector('[data-error="nothing_left"]')).not.toBeNull();
  });

  it('can be stopped, and says what that does and does not undo', async () => {
    const s = await scene(<ReplyOptions />, {
      answer: () => new Promise(() => undefined),
      first: async (desk, chat) => {
        await asked()(desk, chat);
        void desk.send(chat, { kind: 'seen', remember: false });
      },
    });
    expect(s.container.querySelector('[data-answer="sending"]')).not.toBeNull();
    act(() => s.desk.stop());
    await settle();
    // (The real client turns the abort into a stop; the one in this test never answers.)
    expect(s.narrator.replyBodies).toHaveLength(1);
  });
});

describe('the stop coach', () => {
  const show = (reason: StopReason, lang: 'en' | 'es' | 'ja' = 'en') =>
    renderScreen(
      <StopCoach
        by="device"
        situation={{
          stop: true,
          reason,
          care: [],
          ...(reason === 'silence' || reason === 'fading' ? { count: { n: 3, days: 9 }, asOf: '2025-02-01T10:00:00' } : { where: 'incoming' as const, words: 'the words' }),
        }}
      />,
      { lang },
    ).container;

  it.each(STOP_REASONS)('%s: a title, a reason and something to do, in three languages, and no hole left open', (reason) => {
    for (const lang of LANGUAGES) {
      const c = show(reason, lang);
      expect(c.querySelector('h1')!.textContent).toBe(words(lang)(STOP_WORDS[reason].title));
      expect(c.querySelectorAll('.advice li').length).toBeGreaterThanOrEqual(2);
      expect(c.textContent).not.toMatch(/\{[a-z]+\}/);
    }
  });

  it.each(STOP_REASONS)('%s: the only way on is back to the message', (reason) => {
    const c = show(reason);
    const controls = Array.from(c.querySelectorAll('a, button, input')).map((el) => [el.tagName, el.getAttribute('href')]);
    expect(controls).toEqual([['A', '#/reply']]);
  });

  it('shows the crisis lines and never quotes a crisis or a threat back', () => {
    const crisis = show('crisis');
    expect(crisis.textContent).toContain(t('safety.crisis'));
    expect(crisis.textContent).toContain(t('safety.emergency'));
    expect(crisis.textContent).not.toContain('the words');
    expect(crisis.querySelector('.card--warn')).not.toBeNull();
    const danger = show('danger');
    expect(danger.textContent).toContain(t('safety.emergency'));
    expect(danger.textContent).not.toContain('the words');
    expect(show('said-no').querySelector('.card--warn')).toBeNull();
    expect(show('said-no').querySelector('[data-stop-words]')!.textContent).toBe(t('reply.quote', { text: 'the words' }));
  });

  it('counts a silence as of the end of the export', () => {
    const c = show('silence');
    expect(c.textContent).toContain(t('reply.stop.silence.body', { n: '3', days: '9' }));
    expect(c.textContent).toContain(t('reply.stop.silence.asof', { date: '1 Feb 2025' }));
  });

  it('never says "0 days ago" or "1 days ago"', () => {
    const say = (reason: 'silence' | 'fading', days: number): string =>
      renderScreen(<StopCoach by="device" situation={{ stop: true, reason, where: 'chat', count: { n: 3, days }, care: [] }} />).container.textContent ?? '';
    expect(say('silence', 0)).toContain(t('reply.stop.silence.body.same', { n: '3' }));
    expect(say('silence', 1)).toContain(t('reply.stop.silence.body.day', { n: '3' }));
    expect(say('fading', 1)).toContain(t('reply.stop.fading.body.day', { n: '3' }));
    for (const days of [0, 1]) expect(say('silence', days)).not.toMatch(/[01] days/);
  });

  it.each(MODEL_STOPS)('%s from the model: says that an AI judged it, after the text was sent', async (reason) => {
    const s = await open({ answer: async () => ({ replies: { v: 1, lang: 'en', stop: reason, options: replyOptions() }, model: 'm' }) });
    expect(s.container.querySelector(`[data-stop="${reason}"][data-stop-by="model"]`)).not.toBeNull();
    expect(s.container.textContent).toContain(t('reply.stop.model'));
    expect(s.container.textContent).not.toContain(t('reply.stop.device'));
    expect(s.container.querySelector('.draft')).toBeNull();
    expect(await s.services.storage.listReplies()).toEqual([]);
  });

  it('takes the place of the replies on the page', async () => {
    const s = await scene(<ReplyOptions />, { first: asked(), prepared: stopped({ reason: 'needs-space', where: 'chat', words: 'i need some time', message: { id: 'm3', iso: '2025-02-01T10:00:00', sender: 'them' } }) });
    expect(s.container.querySelector('[data-stop="needs-space"]')).not.toBeNull();
    expect(s.container.textContent).toContain(t('reply.stop.where.chat', { date: '1 Feb 2025' }));
    expect(button(s.container, t('reply.options.again'))).toBeUndefined();
  });
});

describe('after "it could be"', () => {
  it('offers no drafts, names no reason, shows the crisis line and the way back', async () => {
    const s = await scene(<ReplyOptions />, {
      first: async (desk, chat) => {
        await asked()(desk, chat);
        desk.settle(true);
      },
    });
    expect(s.container.querySelector('h1')!.textContent).toBe(t('reply.doubt.left.title'));
    expect(s.container.textContent).toContain(t('safety.crisis'));
    expect(Array.from(s.container.querySelectorAll('main a, main button')).map((a) => a.getAttribute('href'))).toEqual(['#/reply']);
  });
});

describe('without the service', () => {
  const local = (withChat = true) => async (desk: Parameters<typeof agreed>[0], chat: Parameters<typeof agreed>[1]) => {
    desk.edit({ chatId: withChat ? 'one' : null, picked: true, text: MESSAGE });
    await desk.look(withChat ? chat : null, { lang: 'en', canSend: false });
  };

  it('shows what the chat shows, and why there are no drafts', async () => {
    const s = await scene(<ReplyOptions />, { narrator: null, first: local() });
    expect(s.container.querySelector('[data-answer="local"]')).not.toBeNull();
    expect(s.container.textContent).toContain(t('reply.off.unset'));
    expect(s.container.querySelectorAll('[data-local="moments"] .moment')).toHaveLength(2);
    expect(s.container.querySelector('[data-evidence]')!.textContent).toContain('41');
    expect(s.container.textContent).toContain(t('reply.ev.note'));
  });

  it('says so when there is nothing to show, and what to do without a chat', async () => {
    const empty = preparedFixture({ local: { style: null, evidence: [], moments: [] } });
    const s = await scene(<ReplyOptions />, { narrator: null, first: local(), prepared: empty });
    expect(s.container.textContent).toContain(t('reply.local.moments.none'));
    expect(s.container.textContent).toContain(t('reply.local.evidence.none'));
    const none = await scene(<ReplyOptions />, { narrator: null, first: local(false), prepared: empty });
    expect(none.container.textContent).toContain(t('reply.local.nochat'));
  });

  it('sends whoever comes without an answer back to the message', async () => {
    await scene(<ReplyOptions />);
    expect(window.location.hash).toBe('#/reply');
  });
});
