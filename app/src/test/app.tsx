import { IDBFactory } from 'fake-indexeddb';
import type { ReactElement } from 'react';
import { createEngine, type Engine } from '../engine/client';
import { handleRequest } from '../engine/pipeline';
import { CHAT_TEXT, standInCore } from '../engine/stand-in-core.test-util';
import type { CoreApi } from '../core';
import { I18nProvider, makeI18n } from '../i18n';
import { RunnerProvider } from '../narrator/RunnerContext';
import { ServicesProvider, type Services } from '../services';
import { SessionProvider, type Session } from '../session';
import { createStorage, type ChatRecord, type Language, type Settings, type Storage } from '../storage';
import { render, type Rendered } from './render';

// Test harness for screens: real storage on an in-memory IndexedDB, and the real engine
// client running the real pipeline in-process with the stand-in core.

export function testEngine(core: CoreApi = standInCore): Engine {
  return createEngine({ loadLocal: async () => (request, emit, pause) => handleRequest(core, request, emit, pause) });
}

export function testServices(over: Partial<Services> = {}): Services {
  return {
    storage: createStorage(new IDBFactory()),
    engine: testEngine(),
    loadSample: async () => CHAT_TEXT,
    narrator: null,
    ...over,
  };
}

export interface ScreenOptions {
  lang?: Language;
  services?: Services;
  settings?: Settings;
  chats?: readonly ChatRecord[];
  justDeleted?: boolean;
}

export interface RenderedScreen extends Rendered {
  services: Services;
  session: Session;
  /** Every setSetting call the screen made, in order. */
  settingsSet: [keyof Settings, unknown][];
}

/** Render one screen with everything it may ask for from context. */
export function renderScreen(ui: ReactElement, options: ScreenOptions = {}): RenderedScreen {
  const services = options.services ?? testServices();
  const lang = options.lang ?? 'en';
  const settingsSet: [keyof Settings, unknown][] = [];
  const session: Session = {
    settings: options.settings ?? {},
    chats: options.chats ?? [],
    lang,
    setSetting: async (name, value) => {
      settingsSet.push([name, value]);
      await services.storage.setSetting(name, value);
    },
    refreshChats: () => services.storage.listChats(),
    reset: () => undefined,
    justDeleted: options.justDeleted ?? false,
  };
  const view = render(
    <ServicesProvider services={services}>
      <SessionProvider session={session}>
        <I18nProvider lang={lang}>
          <RunnerProvider>{ui}</RunnerProvider>
        </I18nProvider>
      </SessionProvider>
    </ServicesProvider>,
  );
  return { ...view, services, session, settingsSet };
}

export const words = (lang: Language = 'en') => makeI18n(lang).t;
export type { Storage };
