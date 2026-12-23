// DESIGN's interface icons (design/icons/*.svg: 24 px box, 2 px pen stroke, currentColor),
// inlined at build time so they take the colour of the text around them. They are always
// decorative here (aria-hidden): the words next to an icon carry the meaning.

export const ICON_NAMES = [
  'overview',
  'chats',
  'settings',
  'file',
  'paste',
  'device',
  'lock',
  'no-eye',
  'person',
  'trash',
  'check',
  'chevron',
  'plus',
  'notice',
  'info',
  'dot',
  'ring',
  'send',
  'reply',
  'copy',
  'image',
  'pause',
  'history',
  'download',
] as const;

export type IconName = (typeof ICON_NAMES)[number];

const files = import.meta.glob<string>('../../../design/icons/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** The drawing inside each file's <svg> element, keyed by icon name. */
const INNER = new Map<string, string>();
for (const [path, source] of Object.entries(files)) {
  const name = path.slice(path.lastIndexOf('/') + 1, -'.svg'.length);
  const inner = /<svg[^>]*>([\s\S]*)<\/svg>/.exec(source)?.[1];
  if (inner) INNER.set(name, inner.trim());
}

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
      dangerouslySetInnerHTML={{ __html: INNER.get(name) ?? '' }}
    />
  );
}
