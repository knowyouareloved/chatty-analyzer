import { useEffect } from 'react';
import { I18nProvider } from './i18n';
import { RunnerProvider, useRunner } from './narrator/RunnerContext';
import { SharedProvider } from './native/shared';
import { UpdatePrompt } from './pwa/UpdatePrompt';
import { navigate, routeHref, useRoute, type Route } from './router';
import { Chats } from './screens/Chats';
import { Consent } from './screens/Consent';
import { Guide } from './screens/Guide';
import { History } from './screens/History';
import { HistoryItem } from './screens/HistoryItem';
import { Import } from './screens/Import';
import { Narrative } from './screens/Narrative';
import { NoStorage, NotFound } from './screens/NotFound';
import { Overview, OverviewEmpty } from './screens/Overview';
import { DeskProvider, useDesk } from './reply/DeskContext';
import { Reply } from './screens/Reply';
import { ReplyOptions } from './screens/ReplyOptions';
import { ReplyPicture } from './screens/ReplyPicture';
import { ReplySend } from './screens/ReplySend';
import { Report } from './screens/Report';
import { Settings } from './screens/Settings';
import { Start } from './screens/Start';
import { Welcome } from './screens/Welcome';
import { Who } from './screens/Who';
import { ServicesProvider, useServices, type Services } from './services';
import { SessionProvider, useBoot, useSession } from './session';
import { oldEnough } from './shell/age';
import { Crash } from './shell/Crash';
import type { ChatRecord, Language } from './storage';

/** Replace the current address with another, once, after render. */
function Redirect({ to }: { to: Route }) {
  useEffect(() => {
    navigate(to, { replace: true });
  }, [to]);
  return null;
}

/** "Help with a reply" on a chat: the reply helper, with that chat chosen. */
function ReplyFrom({ chatId }: { chatId: string }) {
  const desk = useDesk();
  useEffect(() => {
    if (desk.get().draft.chatId !== chatId || !desk.get().draft.picked) desk.edit({ chatId, picked: true });
    navigate({ name: 'reply', step: 'write' }, { replace: true });
  }, [desk, chatId]);
  return null;
}

/** Which screen an address shows, given what is stored on this device. */
function Screens() {
  const route = useRoute();
  const session = useSession();

  // Nothing is reachable before the age gate, whatever the address says.
  if (!oldEnough(session.settings)) return <Welcome />;

  const byId = (id: string) => session.chats.find((chat) => chat.id === id);
  // A screen about a chat starts afresh when "you" changes, here or in another tab: every
  // number and sentence on it says "you" about somebody.
  // (`importedAt` changes with every newer export, also with one that only takes words back.)
  const keyOf = (chat: ChatRecord) => `${chat.id}/${chat.me ?? ''}/${chat.messageCount}/${chat.importedAt}`;

  switch (route.name) {
    case 'welcome':
      return <Redirect to={{ name: 'home' }} />;
    case 'home': {
      const last = session.settings.lastChatId ? byId(session.settings.lastChatId) : undefined;
      const chat = last ?? session.chats.find((c) => c.meAnswered) ?? session.chats[0];
      if (!chat) return <OverviewEmpty />;
      if (!chat.meAnswered) return <Who key={chat.id} chat={chat} />;
      return <Overview key={keyOf(chat)} chat={chat} />;
    }
    case 'start':
      return <Start />;
    case 'import':
      return <Import />;
    case 'guide':
      return <Guide key={route.app} app={route.app} />;
    case 'history':
      return <History />;
    case 'history-item':
      return <HistoryItem key={route.id} id={route.id} />;
    case 'who': {
      const chat = byId(route.chatId);
      return chat ? <Who key={chat.id} chat={chat} /> : <NotFound />;
    }
    case 'overview': {
      const chat = byId(route.chatId);
      if (!chat) return <NotFound />;
      // The numbers need to know who "you" is first.
      if (!chat.meAnswered) return <Redirect to={{ name: 'who', chatId: chat.id }} />;
      return <Overview key={keyOf(chat)} chat={chat} />;
    }
    case 'report': {
      const chat = byId(route.chatId);
      if (!chat) return <NotFound />;
      if (!chat.meAnswered) return <Redirect to={{ name: 'who', chatId: chat.id }} />;
      return <Report key={`${keyOf(chat)}/${route.part}`} chat={chat} part={route.part} />;
    }
    case 'narrative': {
      const chat = byId(route.chatId);
      if (!chat) return <NotFound />;
      if (!chat.meAnswered) return <Redirect to={{ name: 'who', chatId: chat.id }} />;
      return <Narrative key={keyOf(chat)} chat={chat} />;
    }
    case 'consent': {
      const chat = byId(route.chatId);
      if (!chat) return <NotFound />;
      if (!chat.meAnswered) return <Redirect to={{ name: 'who', chatId: chat.id }} />;
      return <Consent key={keyOf(chat)} chat={chat} />;
    }
    case 'reply':
      switch (route.step) {
        case 'write':
          return <Reply />;
        case 'send':
          return <ReplySend />;
        case 'options':
          return <ReplyOptions />;
        case 'picture':
          return <ReplyPicture />;
      }
      break;
    case 'reply-from': {
      const chat = byId(route.chatId);
      if (!chat) return <NotFound />;
      if (!chat.meAnswered) return <Redirect to={{ name: 'who', chatId: chat.id }} />;
      return <ReplyFrom chatId={chat.id} />;
    }
    case 'chats':
      return <Chats />;
    case 'settings':
      return <Settings />;
    case 'not-found':
      return <NotFound />;
  }
}

/**
 * What another tab does to a chat holds here too. Whatever this tab still has on its way for
 * the chat is abandoned, and nothing worked out from how it was before stays on the screen.
 */
function OtherTabs() {
  const { storage, engine } = useServices();
  const session = useSession();
  const runner = useRunner();
  const desk = useDesk();
  const refresh = session.refreshChats;
  useEffect(
    () =>
      storage.onElsewhere(({ chatId, what }) => {
        runner?.forget(chatId);
        if (what === 'deleted') {
          desk.wipe(chatId);
          engine.forget();
        } else desk.forget(chatId);
        if (what !== 'agreement') void refresh().catch(() => undefined);
      }),
    [storage, engine, runner, desk, refresh],
  );
  return null;
}

/** The screens, with a plain message instead of a blank page if one of them breaks. */
function Guarded({ lang }: { lang: Language }) {
  const route = useRoute();
  return (
    <Crash lang={lang} resetKey={routeHref(route)}>
      <Screens />
    </Crash>
  );
}

function Booted({ pwa }: { pwa: boolean }) {
  const boot = useBoot();
  if (boot.state === 'loading') return null;
  if (boot.state === 'no-storage') {
    return (
      <I18nProvider lang={boot.lang}>
        <NoStorage />
      </I18nProvider>
    );
  }
  return (
    <SessionProvider session={boot.session}>
      <I18nProvider lang={boot.session.lang}>
        <RunnerProvider>
          <DeskProvider>
            {pwa && <UpdatePrompt held={!oldEnough(boot.session.settings)} />}
            <OtherTabs />
            <SharedProvider>
              <Guarded lang={boot.session.lang} />
            </SharedProvider>
          </DeskProvider>
        </RunnerProvider>
      </I18nProvider>
    </SessionProvider>
  );
}

interface AppProps {
  services: Services;
  /** Register the service worker and show its prompts (production builds only). */
  pwa?: boolean;
}

export function App({ services, pwa = false }: AppProps) {
  return (
    <ServicesProvider services={services}>
      <Booted pwa={pwa} />
    </ServicesProvider>
  );
}
