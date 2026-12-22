import { useEffect } from 'react';
import { I18nProvider } from './i18n';
import { RunnerProvider } from './narrator/RunnerContext';
import { UpdatePrompt } from './pwa/UpdatePrompt';
import { navigate, routeHref, useRoute, type Route } from './router';
import { Chats } from './screens/Chats';
import { Consent } from './screens/Consent';
import { Import } from './screens/Import';
import { Narrative } from './screens/Narrative';
import { NoStorage, NotFound } from './screens/NotFound';
import { Overview, OverviewEmpty } from './screens/Overview';
import { Report } from './screens/Report';
import { Settings } from './screens/Settings';
import { Welcome } from './screens/Welcome';
import { Who } from './screens/Who';
import { ServicesProvider, type Services } from './services';
import { SessionProvider, useBoot, useSession } from './session';
import { Crash } from './shell/Crash';
import type { Language } from './storage';

/** Replace the current address with another, once, after render. */
function Redirect({ to }: { to: Route }) {
  useEffect(() => {
    navigate(to, { replace: true });
  }, [to]);
  return null;
}

/** Which screen an address shows, given what is stored on this device. */
function Screens() {
  const route = useRoute();
  const session = useSession();

  // Nothing is reachable before the age gate, whatever the address says.
  if (!session.settings.ageConfirmedAt) return <Welcome />;

  const byId = (id: string) => session.chats.find((chat) => chat.id === id);

  switch (route.name) {
    case 'welcome':
      return <Redirect to={{ name: 'home' }} />;
    case 'home': {
      const last = session.settings.lastChatId ? byId(session.settings.lastChatId) : undefined;
      const chat = last ?? session.chats.find((c) => c.meAnswered) ?? session.chats[0];
      if (!chat) return <OverviewEmpty />;
      if (!chat.meAnswered) return <Who key={chat.id} chat={chat} />;
      return <Overview key={chat.id} chat={chat} />;
    }
    case 'import':
      return <Import />;
    case 'who': {
      const chat = byId(route.chatId);
      return chat ? <Who key={chat.id} chat={chat} /> : <NotFound />;
    }
    case 'overview': {
      const chat = byId(route.chatId);
      if (!chat) return <NotFound />;
      // The numbers need to know who "you" is first.
      if (!chat.meAnswered) return <Redirect to={{ name: 'who', chatId: chat.id }} />;
      return <Overview key={chat.id} chat={chat} />;
    }
    case 'report': {
      const chat = byId(route.chatId);
      if (!chat) return <NotFound />;
      if (!chat.meAnswered) return <Redirect to={{ name: 'who', chatId: chat.id }} />;
      return <Report key={`${chat.id}/${route.part}`} chat={chat} part={route.part} />;
    }
    case 'narrative': {
      const chat = byId(route.chatId);
      if (!chat) return <NotFound />;
      if (!chat.meAnswered) return <Redirect to={{ name: 'who', chatId: chat.id }} />;
      return <Narrative key={chat.id} chat={chat} />;
    }
    case 'consent': {
      const chat = byId(route.chatId);
      if (!chat) return <NotFound />;
      if (!chat.meAnswered) return <Redirect to={{ name: 'who', chatId: chat.id }} />;
      return <Consent key={chat.id} chat={chat} />;
    }
    case 'chats':
      return <Chats />;
    case 'settings':
      return <Settings />;
    case 'not-found':
      return <NotFound />;
  }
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
          {pwa && <UpdatePrompt />}
          <Guarded lang={boot.session.lang} />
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
