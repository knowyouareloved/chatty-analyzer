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
  | { name: 'chats' }
  | { name: 'settings' }
  | { name: 'not-found' };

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
    if (first === 'welcome' || first === 'import' || first === 'chats' || first === 'settings') {
      return { name: first };
    }
    return { name: 'not-found' };
  }
  if (first === 'chat' && second) {
    if (parts.length === 2) return { name: 'overview', chatId: second };
    if (parts.length === 3 && third === 'you') return { name: 'who', chatId: second };
    if (parts.length === 3 && isReportPart(third)) return { name: 'report', chatId: second, part: third };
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
