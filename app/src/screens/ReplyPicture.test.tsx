import { act } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NarratorError } from '../narrator/client';
import { scene, type } from '../reply/scene.test-util';
import { SharedProvider } from '../native/shared';
import { createShell, type SharedItem, type Shell } from '../native/shell';
import { renderScreen, testNarrator, testServices, words } from '../test/app';
import { click, settle } from '../test/render';
import { draftFrom, ReplyPicture, type Row } from './ReplyPicture';

// Decoding and drawing are the browser's work and are tested there (tests/replies.mjs). Here
// they are replaced by something that says what it was asked, to test everything around them.
vi.mock('../reply/picture', async (original) => {
  const real = await original<typeof import('../reply/picture')>();
  return {
    ...real,
    decodePicture: async (file: Blob) => {
      if (file.type !== 'image/png') throw new real.PictureError('not-a-picture');
      return { source: null, width: 800, height: 1600, close: () => undefined };
    },
    encodePicture: (_decoded: unknown, trim: { top: number; bottom: number }) => ({ data: `PIXELS-${trim.top}-${trim.bottom}`, width: 800, height: 1600, bytes: 10 }),
  };
});

const t = words();
beforeEach(() => window.history.replaceState(null, '', '#/reply/picture'));

const reading = (...messages: [string, string][]) => async () => ({ reading: { v: 1, messages: messages.map(([sender, text]) => ({ sender, text })) } });
const pause = () => act(() => new Promise<void>((r) => setTimeout(r, 160)));

async function pick(c: HTMLElement, kind = 'image/png') {
  const input = c.querySelector<HTMLInputElement>('input[type="file"]')!;
  Object.defineProperty(input, 'files', { configurable: true, value: [new File(['x'], 'a.png', { type: kind })] });
  act(() => void input.dispatchEvent(new Event('change', { bubbles: true })));
  await settle();
  await pause();
}
const open = async (over: Parameters<typeof testNarrator>[0] = {}) => {
  const s = await scene(<ReplyPicture />, { narrator: testNarrator(over) });
  await pick(s.container);
  return s;
};
const agree = async (c: HTMLElement) => {
  click(c.querySelector('[data-agree]'));
  await settle();
};
const use = (c: HTMLElement) => click(c.querySelector('.btn--primary'));

describe('a picture before it is sent', () => {
  it('is shown first: nothing goes by choosing it', async () => {
    const s = await open();
    expect(s.container.querySelector('.shot img')!.getAttribute('src')).toBe('data:image/jpeg;base64,PIXELS-0-0');
    expect(s.container.textContent).toContain(t('reply.shot.where', { host: 'api.rumu.example' }));
    expect(s.narrator.pictures).toEqual([]);
  });

  it('is sent trimmed, exactly as shown, once', async () => {
    const s = await open({ readScreenshot: reading(['them', 'hi']) });
    type(s.container.querySelector('input[type="range"]'), '10');
    // Until the trimmed picture is on the page, there is nothing that could be agreed to.
    expect(s.container.querySelector<HTMLButtonElement>('[data-agree]')!.disabled).toBe(true);
    await pause();
    const src = s.container.querySelector('.shot img')!.getAttribute('src')!;
    await agree(s.container);
    expect(s.narrator.pictures).toHaveLength(1);
    expect(JSON.parse(s.narrator.pictures[0]!)).toEqual({ v: 1, image: { type: 'image/jpeg', data: 'PIXELS-0.1-0' } });
    expect(src).toBe('data:image/jpeg;base64,PIXELS-0.1-0');
  });

  it('says so when the file is not a picture, and lets another be chosen', async () => {
    const s = await scene(<ReplyPicture />, { narrator: testNarrator() });
    await pick(s.container, 'application/pdf');
    expect(s.container.querySelector('.banner--bad')!.textContent).toContain(t('reply.shot.bad.title'));
    await pick(s.container);
    expect(s.container.querySelector('[data-picture="show"]')).not.toBeNull();
  });

  it('is not offered when the service cannot read pictures', async () => {
    const s = await scene(<ReplyPicture />, { narrator: testNarrator({ health: async () => ({ narrative: true, replies: true, screenshot: false }) }) });
    expect(s.container.textContent).toContain(t('reply.off.shot'));
    expect(s.container.querySelector('input[type="file"]')).toBeNull();
  });

  it('is abandoned when the page is left while it is being read', async () => {
    let signal: AbortSignal | undefined;
    const s = await open({ readScreenshot: (_body, given) => ((signal = given), new Promise(() => undefined)) });
    await agree(s.container);
    expect(s.container.querySelector('[data-picture="reading"]')).not.toBeNull();
    expect(signal!.aborted).toBe(false);
    s.unmount();
    expect(signal!.aborted).toBe(true);
  });

  it('gives way to another one that is shared into the app meanwhile, and its late answer goes nowhere', async () => {
    const file = (name: string) => new File(['x'], name, { type: 'image/png' });
    let arrive: () => void = () => undefined;
    const waiting: SharedItem[] = [];
    const shell: Shell = { ...createShell(undefined), native: true, inbox: async () => [...waiting], onInbox: (call) => ((arrive = call), () => undefined) };
    let answer!: (value: { reading: unknown }) => void;
    let signal: AbortSignal | undefined;
    const narrator = testNarrator({ readScreenshot: (_body, given) => ((signal = given), new Promise((resolve) => (answer = resolve))) });
    const view = renderScreen(
      <SharedProvider>
        <ReplyPicture />
      </SharedProvider>,
      { services: testServices({ narrator, shell }), settings: { ageConfirmed: { age: 18, at: 1 } } },
    );
    await settle();
    await pick(view.container);
    await agree(view.container);
    waiting.push({ id: 'b', kind: 'image', name: 'b.png', bytes: 1, at: '', open: async () => file('b.png') });
    act(() => arrive());
    await settle();
    click([...view.container.querySelectorAll('button')].find((b) => b.textContent === t('native.inbox.open'))!);
    await settle(4);
    await pause();
    expect(signal!.aborted).toBe(true);
    expect(view.container.querySelector('[data-picture="show"]')).not.toBeNull();
    await act(async () => answer(await reading(['them', 'from the first picture'])()));
    await settle();
    expect(view.container.querySelector('[data-picture="show"]')).not.toBeNull();
    // And the second can be sent, which the first one's request used to hold up.
    await agree(view.container);
    expect(narrator.pictures).toHaveLength(2);
  });

  it('comes back after an error, with the reason', async () => {
    const s = await open({ readScreenshot: async () => Promise.reject(new NarratorError('budget_exhausted')) });
    await agree(s.container);
    expect(s.container.querySelector('[data-error="budget_exhausted"]')).not.toBeNull();
    expect(s.container.querySelector('.shot img')).not.toBeNull();
  });
});

describe('what was read', () => {
  it('is for the user to correct, and only what they leave goes on', async () => {
    const s = await open({ readScreenshot: reading(['you', 'cofee?'], ['them', 'cant thursday'], ['them', 'friday?']) });
    await agree(s.container);
    expect(s.container.querySelectorAll('[data-row]')).toHaveLength(3);
    type(s.container.querySelector('textarea'), 'coffee?');
    use(s.container);
    await settle();
    expect(window.location.hash).toBe('#/reply');
    expect(s.desk.get().draft).toMatchObject({ text: 'cant thursday\nfriday?', before: [{ sender: 'you', text: 'coffee?' }] });
    expect(s.narrator.replyBodies).toEqual([]);
  });

  it('asks who wrote a message when the picture did not show it', async () => {
    const s = await open({ readScreenshot: reading(['unknown', 'who is this']) });
    await agree(s.container);
    use(s.container);
    expect(s.container.querySelector('[role="alert"]')!.textContent).toBe(t('reply.shot.who.pick'));
    click(s.container.querySelector('[data-row] input'));
    expect(s.container.querySelector('[role="alert"]')).toBeNull();
    use(s.container);
    expect(s.desk.get().draft.text).toBe('who is this');
  });

  it('says when there is nothing of theirs to answer', async () => {
    const s = await open({ readScreenshot: reading(['you', 'hello?']) });
    await agree(s.container);
    use(s.container);
    expect(s.container.querySelector('[role="alert"]')!.textContent).toBe(t('reply.shot.nothem'));
  });

  it('says when no messages were found, and refuses an answer it cannot read', async () => {
    const none = await open({ readScreenshot: reading() });
    await agree(none.container);
    expect(none.container.querySelector('.banner--bad')!.textContent).toContain(t('reply.shot.none.title'));
    const odd = await open({ readScreenshot: async () => ({ reading: 'a string' }) });
    await agree(odd.container);
    expect(odd.container.querySelector('[data-error="unreadable"]')).not.toBeNull();
  });
});

describe('draftFrom', () => {
  const rows = (...lines: [Row['sender'], string][]): Row[] => lines.map(([sender, text], key) => ({ key, sender, text }));

  it('answers their last bubbles together, with at most six lines before them', () => {
    const many = rows(...Array.from({ length: 9 }, (_, i): [Row['sender'], string] => ['you', `line ${i}`]), ['them', 'a'], ['them', 'b']);
    const draft = draftFrom(many)!;
    expect(draft.text).toBe('a\nb');
    expect(draft.before.map((l) => l.text)).toEqual(['line 3', 'line 4', 'line 5', 'line 6', 'line 7', 'line 8']);
  });

  it('leaves out the reader\'s own lines below, and rows emptied by hand', () => {
    expect(draftFrom(rows(['them', 'hey'], ['you', 'yes?'], ['them', '  ']))).toEqual({ text: 'hey', before: [] });
    expect(draftFrom(rows(['you', 'x']))).toBeNull();
    expect(draftFrom([])).toBeNull();
  });
});
