import { describe, expect, it } from 'vitest';
import { prepareReply, type Message, type ReplyInput } from '@rumu/core';
import { scene } from './scene.test-util';
import { ReplySend } from '../screens/ReplySend';
import { ReplyOptions } from '../screens/ReplyOptions';

const messages: Message[] = [];
const say = (d: number, h: number, sender: string, text: string) => {
  const ts = Date.UTC(2025, 5, d, h);
  messages.push({ ts, iso: new Date(ts).toISOString().slice(0, 19), sender, text, kind: 'text' });
};
for (let d = 1; d <= 28; d++) {
  say(d, 9, 'Maya Ortiz', d === 3 ? 'the concert tickets are sold out' : `how is work going ${d}`);
  say(d, 10, 'Leo Brandt', d === 3 ? 'nooo, next time' : `all good here ${d}`);
  say(d, 11, 'Maya Ortiz', 'nice');
  say(d, 12, 'Leo Brandt', 'see you later then');
}
const real = (extra: Message[] = [], chat = true) => (input: Record<string, unknown>) => prepareReply(chat ? { messages: [...messages, ...extra], me: 'Leo Brandt' } : null, { ...(input as unknown as ReplyInput), now: Date.UTC(2025, 5, 28, 13) });

// Played against the real core by the review of section 3: each of these once got through.

describe('is anything sent that the preview does not say in words', () => {
  it('a loss', async () => {
    const s = await scene(<ReplySend />, { prepared: real(), first: async (desk, chat) => { desk.edit({ chatId: 'one', picked: true, text: 'my grandma died last night' }); await desk.look(chat, { lang: 'en', canSend: true }); } });
    const request = s.desk.chosen()!;
    expect(request.care).toEqual(['loss']);
    const page = s.container.cloneNode(true) as HTMLElement; page.querySelector('[data-raw]')?.remove();
    expect(page.querySelector('[data-part="care"]'), 'care is sent, and only the raw text says so').not.toBeNull();
  });
  it('how fast they wrote back after a moment', async () => {
    const s = await scene(<ReplySend />, { prepared: real(), first: async (desk, chat) => { desk.edit({ chatId: 'one', picked: true, text: 'got two concert tickets, come with me' }); await desk.look(chat, { lang: 'en', canSend: true }); } });
    const m = s.desk.chosen()!.moments!;
    expect(m[0]!.backMin).toBe(60);
    const page = s.container.cloneNode(true) as HTMLElement; page.querySelector('[data-raw]')?.remove();
    expect(page.textContent, 'the hour is sent and not shown').toMatch(/60\smin|1\sh|1\shour/);
  });
});
describe('a way round the coach', () => {
  const kid: Message[] = [{ ts: Date.UTC(2025, 5, 28, 12, 30), iso: '2025-06-28T12:30:00', sender: 'Maya Ortiz', text: 'im 15 btw', kind: 'text' }];
  it('the same message without the chat', async () => {
    let withChat = true;
    const s = await scene(<ReplyOptions />, { prepared: (i) => real(kid, withChat)(i), first: async (desk, chat) => {
      desk.edit({ chatId: 'one', picked: true, text: 'are you free on friday?' });
      expect(await desk.look(chat, { lang: 'en', canSend: true })).toBe('stop');
      withChat = false;
      desk.edit({ chatId: null, picked: true });
      expect(await desk.look(null, { lang: 'en', canSend: true }), 'one tap on "no chat" and the drafts come').toBe('stop');
    } });
    expect(s).toBeTruthy();
  });
  it('asking again after the model said stop', async () => {
    let n = 0;
    await scene(<ReplyOptions />, { prepared: real(), answer: async () => (n++ === 0 ? { replies: { v: 1, lang: 'en', stop: 'said-no', options: [] }, model: 'm' } : { replies: { v: 1, lang: 'en', stop: 'none', options: [{ text: 'all good here', why: 'It answers what they asked.', basis: [{ kind: 'style', fact: 'length' }] }] }, model: 'm' }), first: async (desk, chat) => {
      desk.edit({ chatId: 'one', picked: true, text: 'i think we both know this is not it' });
      await desk.look(chat, { lang: 'en', canSend: true });
      await desk.send(chat, { kind: 'seen', remember: false });
      expect(desk.get().answer).toMatchObject({ state: 'stop', by: 'model' });
      const again = await desk.look(chat, { lang: 'en', canSend: true });
      await desk.send(chat, { kind: 'seen', remember: false });
      expect([again, desk.get().answer.state], 'the same message once more, and this time there are drafts').toEqual(['stop', 'stop']);
    } });
  });
});
