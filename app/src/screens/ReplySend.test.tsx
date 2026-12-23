import { beforeEach, describe, expect, it } from 'vitest';
import { REPLY_PARTS, type ReplyRequest } from '../core';
import { replyText } from '../reply/parts';
import { asked, preparedFixture, scene, THEM, type Scene } from '../reply/scene.test-util';
import { words } from '../test/app';
import { click, settle } from '../test/render';
import { ReplySend } from './ReplySend';

const t = words();
beforeEach(() => window.history.replaceState(null, '', '#/reply/send'));

const shown = (s: Scene) => JSON.parse(s.container.querySelector('pre.raw')!.textContent!) as ReplyRequest;
const part = (s: Scene, name: string) => s.container.querySelector(`[data-part="${name}"]`)!;
const flip = (el: Element) => click(el.querySelector('input[role="switch"]'));

describe('the preview', () => {
  it('shows every part of the request, and nothing is sent by looking', async () => {
    const everything = preparedFixture({}, { avoid: ['an earlier draft'], care: ['substances'] });
    const s = await scene(<ReplySend />, { first: asked(), prepared: everything });
    for (const name of ['incoming', 'care', ...REPLY_PARTS]) expect(part(s, name), name).not.toBeNull();
    expect(shown(s)).toEqual(JSON.parse(replyText(everything.request!)));
    const text = s.container.textContent!;
    const r = everything.request!;
    // Every word that would leave is on the page outside the raw view too.
    for (const line of [r.incoming.text, r.note!, r.before![0]!.text, r.moments![0]!.them, r.moments![0]!.you, r.avoid![0]!, 'no way', 'haha']) expect(text).toContain(line);
    expect(text).toContain(t('reply.send.care', { topics: t('safety.flag.substances') }));
    expect(s.narrator.replyBodies).toEqual([]);
    expect(s.narrator.healthChecks).toBe(0);
  });

  it('has a switch on every part except their message and the note to be careful', async () => {
    const s = await scene(<ReplySend />, { first: asked(), prepared: preparedFixture({}, { avoid: ['x'], care: ['control'] }) });
    expect(part(s, 'incoming').querySelector('input')).toBeNull();
    expect(part(s, 'care').querySelector('input')).toBeNull();
    for (const name of REPLY_PARTS) expect(part(s, name).querySelector('input[role="switch"]'), name).not.toBeNull();
  });

  it('takes out what is switched off, from the page and from what is sent, and puts it back', async () => {
    const s = await scene(<ReplySend />, { first: asked() });
    flip(part(s, 'style'));
    expect(shown(s).style).toBeUndefined();
    expect(part(s, 'style').getAttribute('data-off')).toBe('true');
    expect(part(s, 'style').textContent).not.toContain('no way');
    expect(part(s, 'style').textContent).toContain(t('reply.send.off'));
    flip(part(s, 'style'));
    expect(shown(s).style).toBeDefined();
    // One single moment.
    flip(s.container.querySelector('[data-moment="m12"]')!);
    expect(shown(s).moments!.map((m) => m.id)).toEqual(['m25']);
    expect(part(s, 'moments').textContent).not.toContain('free tomorrow?');
    // And both: the list goes altogether.
    flip(s.container.querySelector('[data-moment="m25"]')!);
    expect(shown(s).moments).toBeUndefined();
  });

  it('sends exactly what is left on the page, once', async () => {
    const s = await scene(<ReplySend />, { first: asked() });
    flip(part(s, 'them'));
    flip(s.container.querySelector('[data-moment="m12"]')!);
    const before = shown(s);
    click(s.container.querySelector('[data-agree]'));
    await settle();
    expect(s.narrator.replyBodies).toHaveLength(1);
    expect(JSON.parse(s.narrator.replyBodies[0]!)).toEqual(before);
    expect(window.location.hash).toBe('#/reply/options');
    expect(await s.services.storage.listReplyConsents()).toEqual([]);
  });

  it('remembers only when asked to, with an empty box to begin with', async () => {
    const s = await scene(<ReplySend />, { first: asked() });
    const box = s.container.querySelector<HTMLInputElement>('[data-remember]')!;
    expect(box.checked).toBe(false);
    flip(part(s, 'evidence'));
    click(box);
    click(s.container.querySelector('[data-agree]'));
    await settle();
    expect((await s.services.storage.getReplyConsent('one'))!.parts).toEqual(['before', 'style', 'them', 'moments', 'slang']);
  });

  it('offers no remembering without a chat, and does not name anyone', async () => {
    const s = await scene(<ReplySend />, { first: asked(false) });
    expect(s.container.querySelector('[data-remember]')).toBeNull();
    expect(s.container.textContent).not.toContain(THEM);
    expect(s.container.textContent).toContain(t('reply.send.other'));
  });

  it('says where it goes and who has not agreed', async () => {
    const s = await scene(<ReplySend />, { first: asked() });
    expect(s.container.textContent).toContain(t('consent.where', { host: 'api.rumu.example' }));
    expect(s.container.textContent).toContain(t('consent.other', { name: THEM }));
    // The two answers look the same: no primary button on this page.
    expect(s.container.querySelector('.btn--primary')).toBeNull();
  });

  it('sends whoever comes without a request (a reload, a deep link) back to the message', async () => {
    await scene(<ReplySend />);
    expect(window.location.hash).toBe('#/reply');
  });

  it('puts the doubt first, with two answers that look the same and none chosen', async () => {
    const unsure = preparedFixture({ situation: { stop: false, care: [], doubt: true } as never });
    const s = await scene(<ReplySend />, { first: asked(), prepared: unsure });
    const doubt = s.container.querySelector('[data-doubt]')!;
    expect(doubt.compareDocumentPosition(part(s, 'incoming')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const [yes, no] = Array.from(doubt.querySelectorAll('button'));
    expect(yes!.className).toBe(no!.className);
    click(no!);
    expect(s.container.querySelector('[data-doubt]')).toBeNull();
    expect(s.container.querySelector('[data-agree]')).not.toBeNull();
    const again = await scene(<ReplySend />, { first: asked(), prepared: unsure });
    click(again.container.querySelector('[data-doubt] button'));
    await settle();
    expect(window.location.hash).toBe('#/reply/options');
    expect(again.desk.get().answer).toEqual({ state: 'left' });
    expect(again.narrator.replyBodies).toEqual([]);
  });
});
