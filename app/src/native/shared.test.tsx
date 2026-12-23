import { describe, expect, it } from 'vitest';
import { Page } from '../shell/Page';
import { useAvailability } from '../narrator/useAvailability';
import { useRoute } from '../router';
import { renderScreen, testNarrator, testServices, words } from '../test/app';
import { click, settle } from '../test/render';
import { SharedProvider, useShared } from './shared';
import { createShell, type SharedItem, type Shell } from './shell';

const t = words();
const CONFIRMED = { ageConfirmed: { age: 18, at: 1 } };

function item(id: string, kind: SharedItem['kind'], content: string | Error, name = `${id}.txt`): SharedItem {
  return { id, kind, name, bytes: 1, at: '2026-12-23T10:00:00Z', open: async () => (content instanceof Error ? Promise.reject(content) : new File([content], name)) };
}

/** The app's side of the inbox, with everything asked of the phone written down. */
function phone(items: SharedItem[]) {
  let call: (() => void) | null = null;
  const asked: string[] = [];
  const shell: Shell = {
    ...createShell(undefined),
    native: true,
    inbox: async () => (asked.push('inbox'), [...items]),
    done: async (id) => {
      asked.push(`done ${id}`);
      items.splice(items.findIndex((i) => i.id === id), 1);
    },
    onInbox: (callback) => ((call = callback), () => (call = null)),
  };
  return { shell, asked, arrive: (next: SharedItem) => (items.push(next), call?.()), listening: () => call !== null };
}

function Takes({ target, take, ready }: { target: 'file' | 'image'; take: (file: File) => void | Promise<void>; ready?: boolean }) {
  useShared(target, take, ready);
  return null;
}

/** Two screens: the taker is only there on its own address, and is ready a moment later. */
function AsRouted({ take }: { take: (file: File) => void }) {
  const route = useRoute();
  return <Page title="x">{route.name === 'reply' ? <Late take={take} /> : <h1>x</h1>}</Page>;
}
function Late({ take }: { take: (file: File) => void }) {
  const { availability } = useAvailability('screenshot', true);
  useShared('image', take, availability === 'ready');
  return <h1>y</h1>;
}

async function show(p: ReturnType<typeof phone>, options: { settings?: object; take?: (file: File) => void | Promise<void>; target?: 'file' | 'image'; ready?: boolean } = {}) {
  window.history.replaceState(null, '', '#/chats');
  const view = renderScreen(
    <SharedProvider>
      <Page title="x">
        <h1>x</h1>
        {options.take && <Takes target={options.target ?? 'file'} take={options.take} ready={options.ready} />}
      </Page>
    </SharedProvider>,
    { services: testServices({ shell: p.shell }), settings: options.settings ?? CONFIRMED },
  );
  await settle(3);
  const button = (label: string) => [...view.container.querySelectorAll('button')].find((b) => b.textContent === label);
  return { ...view, line: () => view.container.querySelector('[data-shared]')?.textContent ?? null, open: () => click(button(t('native.inbox.open'))!), discard: () => click(button(t('native.inbox.discard'))!) };
}

describe('something shared into the app', () => {
  it('is not even looked at before the age question is answered', async () => {
    const p = phone([item('a', 'text', 'hi')]);
    const s = await show(p, { settings: { ageConfirmedAt: 1 } });
    expect([p.asked, p.listening(), s.line()]).toEqual([[], false, null]);
  });

  it('in a browser there is nothing: no line, no call', async () => {
    const p = phone([item('a', 'text', 'hi')]);
    const s = await show({ ...p, shell: { ...p.shell, native: false } });
    expect([p.asked, s.line()]).toEqual([[], null]);
  });

  it('waits as one line, the newest first, also when it arrives while the app is open', async () => {
    const p = phone([item('a', 'file', 'x', 'old chat.zip')]);
    const s = await show(p);
    expect(s.line()).toContain('old chat.zip');
    p.arrive(item('b', 'image', 'x'));
    await settle(3);
    expect(s.line()).toContain(t('native.inbox.image'));
    expect(p.asked.filter((x) => x.startsWith('done'))).toEqual([]);
  });

  it('thrown away: deleted on the phone, and the one before it is offered', async () => {
    const p = phone([item('a', 'file', 'x', 'a.zip'), item('b', 'image', 'x')]);
    const s = await show(p);
    s.discard();
    await settle(2);
    expect(p.asked).toContain('done b');
    expect(s.line()).toContain('a.zip');
  });

  it('a short text is the message to answer', async () => {
    const p = phone([item('a', 'text', 'are you free?')]);
    const s = await show(p);
    s.open();
    await settle(4);
    expect(window.location.hash).toBe('#/reply');
    expect(s.desk.get().draft.text).toBe('are you free?');
    expect(p.asked).toContain('done a');
  });

  it('a long text is a pasted chat, and goes where a file goes', async () => {
    const files: File[] = [];
    const p = phone([item('a', 'text', 'x'.repeat(20_000))]);
    const s = await show(p, { take: (file) => void files.push(file) });
    s.open();
    await settle(4);
    expect(files.map((f) => f.name)).toEqual(['shared.txt']);
    expect(s.desk.get().draft.text).toBe('');
  });

  it('a file is deleted only when the import is through with it, and taken once', async () => {
    let through!: () => void;
    let taken = 0;
    const p = phone([item('a', 'file', 'chat')]);
    const s = await show(p, { take: () => (taken++, new Promise<void>((resolve) => (through = resolve))) });
    s.open();
    await settle(4);
    expect(window.location.hash).toBe('#/import');
    expect([taken, p.asked.includes('done a'), s.line()]).toEqual([1, false, null]);
    through();
    await settle(2);
    expect([taken, p.asked.includes('done a')]).toEqual([1, true]);
  });

  it('an import that fails is through as well', async () => {
    const p = phone([item('a', 'file', 'chat')]);
    const s = await show(p, { take: () => Promise.reject(new Error('not a chat')) });
    s.open();
    await settle(4);
    expect(p.asked).toContain('done a');
  });

  it('a screen that cannot take it now leaves it where it was', async () => {
    const files: File[] = [];
    const p = phone([item('a', 'image', 'x')]);
    const s = await show(p, { target: 'image', ready: false, take: (file) => void files.push(file) });
    s.open();
    await settle(4);
    expect([files, p.asked.includes('done a')]).toEqual([[], false]);
    expect(s.line()).toContain(t('native.inbox.image'));
  });

  it('and is taken as soon as the screen can', async () => {
    const files: File[] = [];
    const p = phone([item('a', 'image', 'x')]);
    const narrator = testNarrator();
    window.history.replaceState(null, '', '#/chats');
    const view = renderScreen(
      <SharedProvider>
        <AsRouted take={(file) => void files.push(file)} />
      </SharedProvider>,
      { services: testServices({ shell: p.shell, narrator }), settings: CONFIRMED },
    );
    await settle(3);
    click([...view.container.querySelectorAll('button')].find((b) => b.textContent === t('native.inbox.open'))!);
    await settle(6);
    expect(files).toHaveLength(1);
  });

  it('gone meanwhile: said, and not offered again', async () => {
    const p = phone([item('a', 'file', new Error('gone'))]);
    const s = await show(p);
    s.open();
    await settle(3);
    expect(s.line()).toBeNull();
    expect(s.container.querySelector('.banner--bad')).not.toBeNull();
  });
});

