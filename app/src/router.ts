import { useSyncExternalStore } from 'react';

// A tiny hash router. Hash routes work unchanged under any mount path (GitHub Pages serves
// the app from /<repo>/) and inside a native wrapper, and need no server rewrites.

export type Route =
  | { name: 'home' } // decides where to go: first run, import, or the last chat
  | { name: 'welcome' }
  | { name: 'import' }
  | { name: 'who'; chatId: string }
  | { name: 'overview'; chatId: string }
  | { name: 'report'; chatId: string; part: ReportPart } // one screen of the full report
  | { name: 'narrative'; chatId: string } // the written report and the states on the way to it
  | { name: 'consent'; chatId: string } // exactly what would be sent, before anything is
  | { name: 'reply'; step: ReplyStep } // the reply helper, one address per step
  | { name: 'reply-from'; chatId: string } // the same, with this chat chosen
  | { name: 'start' } // where to begin, once, after the age gate
  | { name: 'guide'; app: GuideApp } // how to export a chat from one app
  | { name: 'history' }
  | { name: 'history-item'; id: string } // one kept set of replies, as it was
  | { name: 'chats' }
  | { name: 'settings' }
  | { name: 'not-found' };

/** The apps with an export guide. */
export const GUIDE_APPS = ['whatsapp', 'line', 'telegram', 'instagram'] as const;
export type GuideApp = (typeof GUIDE_APPS)[number];

/** The steps of the reply helper. Each has an address of its own, so that going back is always
 *  one step back: writing, seeing what would be sent, the answer; and the way in by picture. */
export const REPLY_STEPS = ['write', 'send', 'options', 'picture'] as const;
export type ReplyStep = (typeof REPLY_STEPS)[number];

/** The screens of the full report, in reading order. */
export const REPORT_PARTS = ['balance', 'rhythm', 'warmth', 'words'] as const;
export type ReportPart = (typeof REPORT_PARTS)[number];

function isReportPart(value: string | undefined): value is ReportPart {
  return (REPORT_PARTS as readonly string[]).includes(value ?? '');
}

export function parseRoute(hash: string): Route {
  const path = hash.replace(/^#/, '').replace(/^\/+|\/+$/g, '');
  if (path === '') return { name: 'home' };
  const parts = path.split('/').map((p) => {
    try {
      return decodeURIComponent(p);
    } catch {
      return p;
    }
  });
  const [first, second, third, fourth] = parts;
  if (parts.length === 1) {
    if (first === 'welcome' || first === 'start' || first === 'import' || first === 'chats' || first === 'history' || first === 'settings') {
      return { name: first };
    }
    if (first === 'reply') return { name: 'reply', step: 'write' };
    return { name: 'not-found' };
  }
  if (first === 'reply' && parts.length === 2) {
    const step = REPLY_STEPS.find((s) => s === second && s !== 'write');
    return step ? { name: 'reply', step } : { name: 'not-found' };
  }
  if (first === 'guide' && parts.length === 2) {
    const app = GUIDE_APPS.find((a) => a === second);
    return app ? { name: 'guide', app } : { name: 'not-found' };
  }
  if (first === 'history' && second && parts.length === 2) return { name: 'history-item', id: second };
  if (first === 'chat' && second) {
    if (parts.length === 2) return { name: 'overview', chatId: second };
    if (parts.length === 3 && third === 'you') return { name: 'who', chatId: second };
    if (parts.length === 3 && isReportPart(third)) return { name: 'report', chatId: second, part: third };
    if (parts.length === 3 && third === 'reply') return { name: 'reply-from', chatId: second };
    if (parts.length === 3 && third === 'narrative') return { name: 'narrative', chatId: second };
    if (parts.length === 4 && third === 'narrative' && fourth === 'send') return { name: 'consent', chatId: second };
  }
  return { name: 'not-found' };
}

export function routeHref(route: Route): string {
  switch (route.name) {
    case 'home':
    case 'not-found':
      return '#/';
    case 'who':
      return `#/chat/${encodeURIComponent(route.chatId)}/you`;
    case 'overview':
      return `#/chat/${encodeURIComponent(route.chatId)}`;
    case 'report':
      return `#/chat/${encodeURIComponent(route.chatId)}/${route.part}`;
    case 'narrative':
      return `#/chat/${encodeURIComponent(route.chatId)}/narrative`;
    case 'consent':
      return `#/chat/${encodeURIComponent(route.chatId)}/narrative/send`;
    case 'guide':
      return `#/guide/${route.app}`;
    case 'history-item':
      return `#/history/${encodeURIComponent(route.id)}`;
    case 'reply':
      return route.step === 'write' ? '#/reply' : `#/reply/${route.step}`;
    case 'reply-from':
      return `#/chat/${encodeURIComponent(route.chatId)}/reply`;
    default:
      return `#/${route.name}`;
  }
}

export function navigate(route: Route, options: { replace?: boolean } = {}): void {
  const href = routeHref(route);
  if (window.location.hash === href) return;
  if (options.replace) {
    window.history.replaceState(null, '', href);
    // replaceState does not fire hashchange; tell subscribers ourselves.
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    window.location.hash = href;
  }
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

const currentHash = () => window.location.hash;

/** The current route; re-renders when the hash changes. */
export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, currentHash, () => '');
  return parseRoute(hash);
}
