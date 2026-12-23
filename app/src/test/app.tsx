import { createShell } from '../native/shell';
import { IDBFactory } from 'fake-indexeddb';
import type { ReactElement } from 'react';
import { createEngine, type Engine } from '../engine/client';
import { handleRequest } from '../engine/pipeline';
import { CHAT_TEXT, standInCore } from '../engine/stand-in-core.test-util';
import type { CoreApi } from '../core';
import { I18nProvider, makeI18n } from '../i18n';
import { RunnerProvider } from '../narrator/RunnerContext';
import type { Desk } from '../reply/desk';
import { DeskProvider, useDesk } from '../reply/DeskContext';
import { ServicesProvider, type Services } from '../services';
import { SessionProvider, type Session } from '../session';
import { createStorage, type ChatRecord, type Language, type Settings, type Storage } from '../storage';
import type { Features, Narrator } from '../narrator/client';
import { narrativeFixture } from '../storage/fixtures.test-util';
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
    saveFile: async () => true,
    narrator: null,
    shell: createShell(undefined),
    ...over,
  };
}

export interface ScreenOptions {
  lang?: Language;
  services?: Services;
  settings?: Settings;
  chats?: readonly ChatRecord[];
  justDeleted?: Session['justDeleted'];
}

export interface RenderedScreen extends Rendered {
  services: Services;
  session: Session;
  /** The reply helper's state, for tests that start in the middle of the flow. */
  desk: Desk;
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
  let desk: Desk | null = null;
  function GrabDesk() {
    desk = useDesk();
    return null;
  }
  const view = render(
    <ServicesProvider services={services}>
      <SessionProvider session={session}>
        <I18nProvider lang={lang}>
          <RunnerProvider>
            <DeskProvider>
              <GrabDesk />
              {ui}
            </DeskProvider>
          </RunnerProvider>
        </I18nProvider>
      </SessionProvider>
    </ServicesProvider>,
  );
  return { ...view, services, session, settingsSet, desk: desk! };
}

export const words = (lang: Language = 'en') => makeI18n(lang).t;
export type { Storage };

/** A backend with every feature switched on. */
export const EVERYTHING: Features = { narrative: true, replies: true, screenshot: true };

/** A narrator that answers from memory and records what it was asked. */
export interface TestNarrator extends Narrator {
  bodies: string[];
  replyBodies: string[];
  pictures: string[];
  healthChecks: number;
}

export function testNarrator(over: Partial<Narrator> = {}): TestNarrator {
  const narrator = {
    origin: 'https://api.rumu.example',
    bodies: [] as string[],
    replyBodies: [] as string[],
    pictures: [] as string[],
    healthChecks: 0,
    health: async () => {
      narrator.healthChecks++;
      return over.health ? over.health() : EVERYTHING;
    },
    write: async (body: string, signal?: AbortSignal) => {
      narrator.bodies.push(body);
      if (over.write) return over.write(body, signal);
      return { narrative: narrativeFixture(), model: 'test-model' };
    },
    replies: async (body: string, signal?: AbortSignal) => {
      narrator.replyBodies.push(body);
      if (over.replies) return over.replies(body, signal);
      throw new Error('this test did not say what the replies are');
    },
    readScreenshot: async (body: string, signal?: AbortSignal) => {
      narrator.pictures.push(body);
      if (over.readScreenshot) return over.readScreenshot(body, signal);
      throw new Error('this test did not say what the picture reads');
    },
  };
  return narrator;
}
