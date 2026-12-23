import { act } from 'react';
import { describe, expect, it } from 'vitest';
import { ServicesProvider } from './services';
import { useBoot, type Session } from './session';
import { chatRecord, compact } from './storage/fixtures.test-util';
import { testServices } from './test/app';
import { render, settle, until } from './test/render';

/** Renders the booted session's state as text and hands the session to the test. */
function Probe({ grab }: { grab: (s: Session) => void }) {
  const boot = useBoot();
  if (boot.state !== 'ready') return <p>{boot.state}</p>;
  grab(boot.session);
  const s = boot.session;
  return <p>{`${s.lang}|${s.chats.map((c) => c.id).join(',')}|${s.settings.ageConfirmed?.at ?? ''}|${s.justDeleted}`}</p>;
}

async function boot() {
  const services = testServices();
  let session!: Session;
  const view = render(
    <ServicesProvider services={services}>
      <Probe grab={(s) => (session = s)} />
    </ServicesProvider>,
  );
  expect(view.container.textContent).toBe('loading');
  // Boot opens the database, which takes as long as it takes: wait for it, not for a count.
  await until(() => view.container.textContent !== 'loading', 'the session to boot');
  await settle();
  return { services, view, session: () => session };
}

describe('session', () => {
  it('loads settings and chats from storage, and follows the browser language until one is chosen', async () => {
    const { view } = await boot();
    expect(view.container.textContent).toBe('en|||false');
  });

  it('has rendered a changed setting by the time setSetting resolves', async () => {
    const { view, session } = await boot();
    // Deliberately outside act(): this is what happens in a browser when a screen awaits the
    // session and then navigates. The next screen must already see the new state.
    await session().setSetting('ageConfirmed', { age: 18, at: 7 });
    expect(view.container.textContent).toBe('en||7|false');
    await act(async () => undefined);
  });

  it('has rendered the new chat list by the time refreshChats resolves', async () => {
    const { services, view, session } = await boot();
    await services.storage.saveChat(chatRecord('one'), compact());
    const chats = await session().refreshChats();
    expect(chats.map((c) => c.id)).toEqual(['one']);
    expect(view.container.textContent).toBe('en|one||false');
    await act(async () => undefined);
  });

  it('switches language when one is chosen and back to the browser when it is cleared', async () => {
    const { view, session } = await boot();
    await session().setSetting('language', 'ja');
    expect(view.container.textContent!.startsWith('ja|')).toBe(true);
    await session().setSetting('language', undefined);
    expect(view.container.textContent!.startsWith('en|')).toBe(true);
    await act(async () => undefined);
  });

  it('forgets everything on reset and remembers that it just did, until the next change', async () => {
    const { services, view, session } = await boot();
    await services.storage.saveChat(chatRecord('one'), compact());
    await session().refreshChats();
    session().reset();
    expect(view.container.textContent).toBe('en|||everything');
    await session().setSetting('ageConfirmed', { age: 18, at: 9 });
    expect(view.container.textContent).toBe('en||9|false');
    await act(async () => undefined);
  });
});
