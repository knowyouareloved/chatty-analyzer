import source from '../../../design/brand/wordmark.svg?raw';

// DESIGN's wordmark, inlined so it takes the text colour (it is drawn with currentColor).
const viewBox = /viewBox="([^"]+)"/.exec(source)?.[1] ?? '0 0 406 124';
const inner = (/<svg[^>]*>([\s\S]*)<\/svg>/.exec(source)?.[1] ?? '').replace(/<!--[\s\S]*?-->/g, '').trim();

export function Wordmark() {
  return (
    <svg
      className="topbar__mark"
      viewBox={viewBox}
      role="img"
      aria-label="RUMU"
      dangerouslySetInnerHTML={{ __html: inner }}
    />
  );
}
