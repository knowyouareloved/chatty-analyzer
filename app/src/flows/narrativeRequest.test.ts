import { describe, expect, it } from 'vitest';
import { chatRecord, compact, statsFixture } from '../storage/fixtures.test-util';
import { testServices } from '../test/app';
import { ChatGone } from './answerWho';
import { prepareRequest } from './narrativeRequest';

async function stored(me: string | null = 'Leo Brandt') {
  const services = testServices();
  const chat = chatRecord('one', { me, meAnswered: true });
  await services.storage.saveChat(chat, compact());
  await services.storage.saveStats({ chatId: 'one', me, stats: statsFixture(), flags: [], computedAt: 1 });
  return { services, chat };
}

describe('prepareRequest', () => {
  it('builds the request from the stored messages and numbers, in the asked language', async () => {
    const { services, chat } = await stored();
    const request = await prepareRequest(services, chat, 'es', false);
    expect(request.v).toBe(1);
    expect(request.lang).toBe('es');
    expect(request.names).toEqual({ you: 'You', them: 'Them' });
    expect(request.stats.totals.messages).toBe(3);
    expect(request.excerpts.map((e) => e.sender)).toEqual(['them', 'you', 'them']);
  });

  it('sends the real names only when asked to', async () => {
    const { services, chat } = await stored();
    expect((await prepareRequest(services, chat, 'en', true)).names).toEqual({ you: 'Leo Brandt', them: 'Maya Ortiz' });
    expect(JSON.stringify(await prepareRequest(services, chat, 'en', false))).not.toContain('Leo Brandt');
  });

  it('treats person B as "you" when the question was skipped', async () => {
    const { services, chat } = await stored(null);
    const request = await prepareRequest(services, chat, 'en', false);
    expect(request.excerpts.map((e) => e.sender)).toEqual(['them', 'you', 'them']);
  });

  it('fails as ChatGone when the chat was deleted meanwhile', async () => {
    const { services, chat } = await stored();
    await services.storage.deleteChat('one');
    await expect(prepareRequest(services, chat, 'en', false)).rejects.toBeInstanceOf(ChatGone);
  });

  it('is the same text every time for the same chat and choices', async () => {
    const { services, chat } = await stored();
    const a = JSON.stringify(await prepareRequest(services, chat, 'en', false));
    const b = JSON.stringify(await prepareRequest(services, chat, 'en', false));
    expect(a).toBe(b);
  });
});
