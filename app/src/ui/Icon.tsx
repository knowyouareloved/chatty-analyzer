import type { ReactNode } from 'react';

// Line icons drawn with the same pen as the rest of RUMU: 24 px box, 2 px stroke, round ends.
// Always decorative here (aria-hidden): the words next to an icon carry the meaning.

export type IconName =
  | 'device'
  | 'check'
  | 'file'
  | 'paste'
  | 'chart'
  | 'chats'
  | 'settings'
  | 'care'
  | 'chevron'
  | 'trash'
  | 'info'
  | 'alert'
  | 'plus'
  | 'globe'
  | 'dot'
  | 'no-cloud'
  | 'refresh';

const PATHS: Record<IconName, ReactNode> = {
  device: (
    <>
      <rect x="7" y="3" width="10" height="18" rx="2.5" />
      <path d="M11 17.5h2" />
    </>
  ),
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  file: (
    <>
      <path d="M13 3H8a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V8z" />
      <path d="M13 3v5h5" />
    </>
  ),
  paste: (
    <>
      <rect x="6" y="5" width="12" height="16" rx="2" />
      <path d="M9.5 5V4a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v1" />
      <path d="M9.5 11h5M9.5 15h3" />
    </>
  ),
  chart: <path d="M5 20v-6M12 20V5M19 20v-9" />,
  chats: (
    <>
      <path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h8A2.5 2.5 0 0 1 17 6.5v4a2.5 2.5 0 0 1-2.5 2.5H9l-3.5 3v-3.2A2.5 2.5 0 0 1 4 10.5z" />
      <path d="M17 9h.5A2.500 2.500 0 0 1 20 11.500v3a2.500 2.500 0 0 1-1.500 2.300V20L15 17h-3" />
    </>
  ),
  settings: (
    <>
      <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="17" r="2" />
    </>
  ),
  care: (
    <>
      <path d="M12 3.5l7 2.5v5.500c0 4.200-2.800 7.600-7 9-4.200-1.400-7-4.800-7-9V6z" />
      <path d="M12 8.500v4.500M12 16.200v.1" />
    </>
  ),
  chevron: <path d="M9.500 5.500L16 12l-6.500 6.500" />,
  trash: (
    <>
      <path d="M4.500 7h15M9.500 7V5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v2" />
      <path d="M6.500 7l.8 11.200A2 2 0 0 0 9.300 20h5.400a2 2 0 0 0 2-1.800L17.500 7" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="8.500" />
      <path d="M12 11v5.500M12 7.700v.1" />
    </>
  ),
  alert: (
    <>
      <circle cx="12" cy="12" r="8.500" />
      <path d="M12 7.500V13M12 16.200v.1" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  globe: (
    <>
      <circle cx="12" cy="12" r="8.500" />
      <path d="M3.500 12h17M12 3.500c2.500 2.300 3.800 5.100 3.800 8.500s-1.300 6.200-3.800 8.500c-2.500-2.300-3.800-5.100-3.800-8.500S9.500 5.800 12 3.500z" />
    </>
  ),
  dot: <circle cx="12" cy="12" r="3" />,
  'no-cloud': (
    <>
      <path d="M7.500 18.500h9a4 4 0 0 0 1.300-7.800A6 6 0 0 0 8 8.200" />
      <path d="M6.200 10.700A4 4 0 0 0 7.500 18.500" />
      <path d="M4.500 4.500l15 15" />
    </>
  ),
  refresh: (
    <>
      <path d="M19 12a7 7 0 0 1-12.300 4.600M5 12a7 7 0 0 1 12.300-4.600" />
      <path d="M17.500 3.500v4h-4M6.500 20.500v-4h4" />
    </>
  ),
};

export function Icon({ name }: { name: IconName }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      data-icon={name}
    >
      {PATHS[name]}
    </svg>
  );
}
