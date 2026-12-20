import { useEffect } from 'react';
import { I18nProvider } from './i18n';
import { navigate, useRoute, type Route } from './router';
import { Chats } from './screens/Chats';
import { Import } from './screens/Import';
import { NoStorage, NotFound } from './screens/NotFound';
import { Overview, OverviewEmpty } from './screens/Overview';
import { Settings } from './screens/Settings';
import { Welcome } from './screens/Welcome';
import { Who } from './screens/Who';
import { ServicesProvider, type Services } from './services';
import { SessionProvider, useBoot, useSession } from './session';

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
    case 'chats':
      return <Chats />;
    case 'settings':
      return <Settings />;
    case 'not-found':
      return <NotFound />;
  }
}

function Booted() {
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
        <Screens />
      </I18nProvider>
    </SessionProvider>
  );
}

export function App({ services }: { services: Services }) {
  return (
    <ServicesProvider services={services}>
      <Booted />
    </ServicesProvider>
  );
}
