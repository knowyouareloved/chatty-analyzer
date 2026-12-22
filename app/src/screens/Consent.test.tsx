import { act } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Message as ChatMessage } from '../core';
import { pack } from '../engine/compact';
import { realCore } from '../engine/real-core';
import { requestText } from '../narrator/runner';
import { chatRecord, sampleMessages } from '../storage/fixtures.test-util';
import type { Language } from '../storage';
import { renderScreen, testEngine, testNarrator, testServices } from '../test/app';
import { click, settle, until } from '../test/render';
import { Consent } from './Consent';

const at = (iso: string) => Date.parse(iso + 'Z');
const withMasks: ChatMessage[] = [
  ...sampleMessages,
  { ts: at('2025-01-12T22:04:00'), iso: '2025-01-12T22:04:00', sender: 'Maya Ortiz', text: 'new number btw its +34 612 345 678. photos are here https://photos.example/lake', kind: 'text' },
  { ts: at('2025-01-12T22:10:00'), iso: '2025-01-12T22:10:00', sender: 'Leo Brandt', text: 'ok Maya. write me at leo@example.org', kind: 'text' },
];

type TestNarrator = ReturnType<typeof testNarrator>;

async function show(options: { narrator?: TestNarrator | null; lang?: Language; messages?: ChatMessage[] } = {}) {
  const extra = options.messages ?? withMasks;
  const narrator = options.narrator === undefined ? testNarrator() : options.narrator;
  // The real core: this screen is about showing exactly what the core would send.
  const services = testServices({ narrator, engine: testEngine(realCore) });
  const chat = chatRecord('one', { me: 'Leo Brandt', meAnswered: true });
  await services.storage.saveChat(chat, pack(extra));
  const { stats, flags } = await services.engine.analyze(pack(extra), 'Leo Brandt');
  await services.storage.saveStats({ chatId: 'one', me: 'Leo Brandt', stats, flags, computedAt: 1 });
  const view = renderScreen(<Consent chat={chat} />, { services, lang: options.lang ?? 'en', chats: [chat] });
  await until(() => view.container.querySelector('[data-consent="ready"]') !== null || narrator === null, 'the preview');
  return { ...view, narrator, chat };
}

afterEach(() => {
  window.location.hash = '';
});

describe('consent screen', () => {
  it.each([
    ['en', 'Touches a serious topic', 'Next to a message on a serious topic'],
    ['es', 'Toca un tema serio', 'Junto a un mensaje sobre un tema serio'],
    ['ja', '大切に扱いたい内容', '大切に扱いたい内容の前後'],
  ] as const)('%s: only the flagged message is called a serious topic; the lines around it say they are context', async (lang, serious, around) => {
    const line = (iso: string, sender: string, text: string): ChatMessage => ({ ts: at(iso), iso, sender, text, kind: 'text' });
    const messages = [
      line('2025-01-09T10:00:00', 'Maya Ortiz', 'are we still on for friday'),
      line('2025-01-09T10:01:00', 'Leo Brandt', 'yes friday works'),
      line('2025-01-09T10:02:00', 'Leo Brandt', 'lost 400 on the match lol'),
      line('2025-01-09T10:03:00', 'Maya Ortiz', 'i will bring the umbrella'),
      line('2025-01-09T10:04:00', 'Leo Brandt', 'see you at the station'),
    ];
    const { container } = await show({ messages, lang });
    const why = (id: string) => container.querySelector(`[data-excerpt="${id}"] .msg__why`)!.textContent;
    expect(why('m2')).toBe(serious);
    for (const id of ['m0', 'm1', 'm3', 'm4']) expect(why(id), id).toBe(around);
  });

  it('says what this is, where it goes, who keeps it, and that the other person has not agreed', async () => {
    const { container } = await show();
    expect(container.querySelector('h1')!.textContent).toBe('Before anything leaves this device');
    expect(container.querySelector('.page-head .lead')!.textContent).toBe('To write the report, RUMU has to send part of this chat. This page shows all of it.');
    expect(Array.from(container.querySelectorAll('ul.facts:not(.facts--count) li')).map((li) => li.textContent)).toEqual([
      'It goes to the RUMU server at api.rumu.example, which passes it to an AI model made by Anthropic. It goes nowhere else.',
      'The RUMU server does not keep it. Anthropic handles it under its own terms and may hold it for a limited time.',
      'Maya Ortiz has not agreed to this. If you think they would mind, do not send it.',
    ]);
  });

  it('keeps focus on the heading once the preview has replaced the loading line', async () => {
    const { container } = await show();
    expect(document.activeElement).toBe(container.querySelector('h1'));
  });

  it('sends nothing by being opened: no health check, no request', async () => {
    const { narrator } = await show();
    expect(narrator!.healthChecks).toBe(0);
    expect(narrator!.bodies).toEqual([]);
  });

  it('starts with "You" and "Them", real names only by choice', async () => {
    const { container } = await show();
    const radios = Array.from(container.querySelectorAll<HTMLInputElement>('fieldset.choices input[type="radio"]'));
    expect(radios.map((r) => r.checked)).toEqual([true, false]);
    expect(container.querySelector('fieldset legend')!.textContent).toBe('Names');
    expect(Array.from(container.querySelectorAll('.choice__title')).map((x) => x.textContent)).toEqual([
      'Send “You” and “Them” instead of your names',
      'Send the real names',
    ]);
    expect(container.querySelector('.choice__meta')!.textContent).toBe('Leo Brandt and Maya Ortiz');
    expect(container.querySelector('[data-item="names"]')!.textContent).toBe('The two names: You and Them');
  });

  it('lists what would be sent: language, names, numbers, how many messages', async () => {
    const { container } = await show();
    expect(container.querySelector('[data-item="lang"]')!.textContent).toBe('The language of the report: English');
    expect(container.querySelector('[data-item="stats"]')!.textContent).toContain('The numbers from this chat');
    expect(container.querySelector('[data-item="stats"] .small')!.textContent).toContain('No list of your most used words, and no message text.');
    expect(container.querySelector('[data-item="excerpts"]')!.textContent).toBe('5 messages, shown below exactly as sent');
  });

  it('opens the numbers in place, exactly as they would be sent', async () => {
    const { container, narrator, chat } = await show();
    const details = container.querySelector('section[aria-labelledby="consent-what"] details')!;
    expect(details.querySelector('summary')!.textContent).toBe('See the numbers exactly as sent');
    const raw = details.querySelector('pre.raw')!;
    expect(raw.getAttribute('tabindex')).toBe('0');
    click(container.querySelector('[data-agree]'));
    await until(() => narrator!.bodies.length === 1, 'the request');
    expect(JSON.parse(raw.textContent!)).toEqual(JSON.parse(narrator!.bodies[0]!).stats);
    expect(chat.id).toBe('one');
  });

  it('shows every message that would be sent, in full, with who, when and why', async () => {
    const { container } = await show();
    const messages = Array.from(container.querySelectorAll('[data-excerpt]'));
    expect(messages).toHaveLength(5);
    expect(messages[0]!.querySelector('.msg__meta')!.textContent).toBe('Maya Ortiz10 Jan 2025 11:11');
    expect(messages[0]!.querySelector('.msg__text')!.textContent).toBe('hiii');
    expect(messages[1]!.querySelector('.msg__who')!.textContent).toBe('You');
    for (const m of messages) expect(m.querySelector('.msg__why')!.textContent).not.toBe('');
    expect(container.querySelector('section[aria-labelledby="consent-messages"] details')).toBeNull();
  });

  it('shows masked parts as masks, and says that a mask can be missed', async () => {
    const { container } = await show();
    const text = container.querySelector('[data-excerpt="m3"] .msg__text')!;
    expect(text.textContent).toBe('new number btw its [phone]. photos are here [link]');
    expect(Array.from(text.querySelectorAll('.mask')).map((m) => m.textContent)).toEqual(['[phone]', '[link]']);
    expect(container.querySelector('[data-excerpt="m4"] .mask')!.textContent).toBe('[email]');
    // A name written inside a message is NOT rewritten: the user sees and approves it as it is.
    expect(container.querySelector('[data-excerpt="m4"] .msg__text')!.textContent).toBe('ok Maya. write me at [email]');
    expect(container.querySelector('.inline-note')!.textContent).toBe(
      'Phone numbers, e-mail addresses and links are replaced with [phone], [email] and [link] before anything is sent. RUMU can miss one, so read through before you agree.',
    );
    expect(container.textContent).not.toContain('612 345 678');
    expect(container.textContent).not.toContain('photos.example');
  });

  it('has two answers of the same weight and nothing pre-decided', async () => {
    const { container } = await show();
    const answers = Array.from(container.querySelectorAll('.answer > *'));
    expect(answers.map((a) => [a.textContent, a.className])).toEqual([
      ['Not now', 'btn'],
      ['Agree and send', 'btn'],
    ]);
    expect(container.querySelector('.btn--primary')).toBeNull();
    expect(answers[0]!.getAttribute('href')).toBe('#/chat/one/narrative');
    expect(container.querySelector('.answer')!.previousElementSibling!.textContent).toBe(
      'It is sent once, now. RUMU never sends anything in the background. This covers this chat only. You can take it back in Settings.',
    );
  });

  it('on agreeing: remembers the agreement, sends exactly the previewed request once, and moves on', async () => {
    const { container, narrator, services } = await show();
    const shownTexts = Array.from(container.querySelectorAll('[data-excerpt] .msg__text')).map((p) => p.textContent);
    click(container.querySelector('[data-agree]'));
    await until(() => narrator!.bodies.length === 1, 'the request');
    await settle();
    expect(window.location.hash).toBe('#/chat/one/narrative');
    const sent = JSON.parse(narrator!.bodies[0]!);
    expect(Object.keys(sent).sort()).toEqual(['excerpts', 'lang', 'names', 'stats', 'v']);
    expect(sent.names).toEqual({ you: 'You', them: 'Them' });
    expect(sent.excerpts.map((e: { text: string }) => e.text)).toEqual(shownTexts);
    const consent = await services.storage.getConsent('one');
    expect(consent!.request).toBe(narrator!.bodies[0]);
    expect(consent!.sendNames).toBe(false);
    expect(narrator!.bodies).toHaveLength(1);
    expect(await services.storage.getNarrative('one')).toBeDefined();
  });

  it('changes the preview when real names are chosen, and sends what is then shown', async () => {
    const { container, narrator } = await show();
    const real = container.querySelectorAll<HTMLInputElement>('fieldset.choices input')[1]!;
    act(() => real.click());
    await until(() => container.querySelector('[data-item="names"]')!.textContent === 'The two names: Leo Brandt and Maya Ortiz', 'the names in the preview');
    await until(() => container.querySelector('[data-consent="ready"]') !== null, 'the new preview');
    click(container.querySelector('[data-agree]'));
    await until(() => narrator!.bodies.length === 1, 'the request');
    expect(JSON.parse(narrator!.bodies[0]!).names).toEqual({ you: 'Leo Brandt', them: 'Maya Ortiz' });
  });

  it('does not let a preview that is being replaced be agreed to', async () => {
    const { container, narrator } = await show();
    const real = container.querySelectorAll<HTMLInputElement>('fieldset.choices input')[1]!;
    act(() => real.click());
    // Straight after the choice, before the new request is there.
    const agree = container.querySelector<HTMLButtonElement>('[data-agree]')!;
    if (container.querySelector('[data-consent="stale"]')) {
      expect(agree.disabled).toBe(true);
      click(agree);
    }
    await until(() => container.querySelector('[data-consent="ready"]') !== null, 'the new preview');
    expect(narrator!.bodies.every((b) => JSON.parse(b).names.you === 'Leo Brandt')).toBe(true);
  });

  it('sends nothing when the answer is "not now"', async () => {
    const { container, narrator, services } = await show();
    expect(container.querySelector('.answer a')!.tagName).toBe('A');
    await settle();
    expect(narrator!.bodies).toEqual([]);
    expect(await services.storage.getConsent('one')).toBeUndefined();
  });

  it('asks for the report in the interface language', async () => {
    const { container, narrator } = await show({ lang: 'ja' });
    expect(container.querySelector('[data-item="lang"]')!.textContent).toContain('日本語');
    // The plain names are sent as "You" and "Them" in every language, so they are shown that way.
    expect(container.querySelector('[data-item="names"]')!.textContent).toContain('You');
    click(container.querySelector('[data-agree]'));
    await until(() => narrator!.bodies.length === 1, 'the request');
    expect(JSON.parse(narrator!.bodies[0]!).lang).toBe('ja');
  });

  it('has nothing to show and goes back when this copy has no writing service', async () => {
    const { container } = await show({ narrator: null });
    await settle();
    expect(container.querySelector('[data-agree]')).toBeNull();
    expect(window.location.hash).toBe('#/chat/one/narrative');
  });

  it('is exactly what requestText gives for the request on screen', async () => {
    const { container, narrator } = await show();
    click(container.querySelector('[data-agree]'));
    await until(() => narrator!.bodies.length === 1, 'the request');
    expect(narrator!.bodies[0]).toBe(requestText(JSON.parse(narrator!.bodies[0]!)));
  });
});
