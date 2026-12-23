import { describe, expect, it } from 'vitest';
import { ApiError } from '../src/errors.ts';
import { checkScreenshot, IMAGE_LIMITS } from '../src/image.ts';
import { base64, jpeg, png, screenshotRequest, segment } from './helpers/images.ts';

function refusal(body: unknown): string {
  try {
    checkScreenshot(body);
    return 'accepted';
  } catch (e) {
    if (!(e instanceof ApiError)) throw e;
    return `${e.code}: ${e.message}`;
  }
}
const withData = (data: unknown, type = 'image/jpeg') => refusal({ v: 1, image: { type, data } });

describe('a screenshot that is taken', () => {
  it.each([
    ['a JPEG as a browser writes it', jpeg(723, 1568), 'image/jpeg', 723, 1568],
    ['a progressive JPEG', jpeg(800, 600, { sof: 0xc2 }), 'image/jpeg', 800, 600],
    ['a JPEG with tables and a colour profile first', jpeg(1568, 700, { before: [...segment(0xe2, new Array(3000).fill(7)), ...segment(0xdb, new Array(65).fill(1)), ...segment(0xc4, new Array(29).fill(2))] }), 'image/jpeg', 1568, 700],
    ['a JPEG with filling bytes between segments', jpeg(90, 80, { before: [0xff, 0xff, ...segment(0xe0, [1, 2, 3])] }), 'image/jpeg', 90, 80],
    ['a PNG', png(640, 1136), 'image/png', 640, 1136],
    ['the largest allowed', png(2000, 2000), 'image/png', 2000, 2000],
    ['the smallest allowed', png(32, 32), 'image/png', 32, 32],
  ])('%s', (_name, bytes, type, width, height) => {
    const checked = checkScreenshot(screenshotRequest(bytes, type));
    expect(checked).toEqual({ type, data: base64(bytes), bytes: bytes.length, width, height });
  });

  it('exactly at the byte limit, whose request fits the body limit', () => {
    const start = jpeg(723, 1568);
    const body = screenshotRequest([...start, ...new Array<number>(IMAGE_LIMITS.bytes - start.length).fill(0)]);
    expect(checkScreenshot(body).bytes).toBe(IMAGE_LIMITS.bytes);
    expect(JSON.stringify(body).length).toBeLessThanOrEqual(IMAGE_LIMITS.bodyBytes);
  });
});

describe('a screenshot that is refused', () => {
  it.each([
    [null, /The body must be an object/],
    [{ v: 1 }, /no "image"/],
    [{ ...screenshotRequest(), lang: 'en' }, /not part of the request/],
    [{ ...screenshotRequest(), v: 2 }, /v must be 1/],
    [{ v: 1, image: { type: 'image/jpeg', data: 'AAAA', name: 'IMG_0001' } }, /image has a field that is not part/],
    [{ v: 1, image: { data: 'AAAA', type: 'image/gif' } }, /image.type must be one of: image\/jpeg, image\/png/],
    [{ v: 1, image: { data: 'AAAA', type: 'image/svg+xml' } }, /image.type must be one of/],
  ])('wrong around the picture %#', (body, message) => {
    expect(refusal(body)).toMatch(message);
  });

  it.each([
    ['nothing', ''], ['a number', 7], ['a list', ['AAAA']], ['a data address', `data:image/jpeg;base64,${base64(jpeg(100, 100))}`],
    ['base64 for addresses', base64(jpeg(723, 1568)).replace('/', '_')], ['a line break inside', `${base64(jpeg(100, 100)).slice(0, 8)}\n   ${base64(jpeg(100, 100)).slice(8)}`],
    ['a cut length', base64(jpeg(100, 100)).slice(0, -1)], ['padding in the middle', 'AA==AAAA'],
  ])('text that is not base64: %s', (_name, data) => {
    expect(withData(data)).toMatch(/^bad_request: image.data must be/);
  });

  it.each([
    ['a web page', [...'<!doctype html><script>'].map((c) => c.charCodeAt(0)), 'image/jpeg'],
    ['a PNG that says it is a JPEG', png(100, 100), 'image/jpeg'],
    ['a JPEG that says it is a PNG', jpeg(100, 100), 'image/png'],
    ['a PNG cut inside its header', png(100, 100).slice(0, 20), 'image/png'],
    ['a PNG whose first part is not the header', png(100, 100).map((b, i) => (i === 12 ? 0x74 : b)), 'image/png'],
    ['a JPEG without a picture', [0xff, 0xd8, 0xff, 0xd9, 0, 0, 0, 0, 0, 0, 0, 0], 'image/jpeg'],
    ['a JPEG with a segment of length zero', [0xff, 0xd8, 0xff, 0xe0, 0, 0, ...jpeg(100, 100)], 'image/jpeg'],
    ['a JPEG whose picture starts beyond what is read', jpeg(100, 100, { before: [...segment(0xe1, new Array(65_000).fill(1)), ...segment(0xe1, new Array(65_000).fill(1))] }), 'image/jpeg'],
  ] as [string, number[], string][])('not the picture it says: %s', (_name, bytes, type) => {
    expect(refusal(screenshotRequest(bytes, type))).toBe(`bad_request: image.data is not a readable ${type}.`);
  });

  it.each([
    [png(2001, 100), 'too_large: image has more than 2000 pixels on a side.'],
    [png(4_000_000_000, 100), 'too_large: image has more than 2000 pixels on a side.'],
    [png(31, 100), 'bad_request: image has fewer than 32 pixels on a side.'],
    [png(0, 0), 'bad_request: image has fewer than 32 pixels on a side.'],
  ])('the wrong number of pixels %#', (bytes, message) => {
    expect(refusal(screenshotRequest(bytes, 'image/png'))).toBe(message);
  });

  it('too many bytes: refused by its length, before its text is looked at', () => {
    const long = '?'.repeat(Math.ceil((IMAGE_LIMITS.bytes + 3) / 3) * 4);
    expect(withData(long)).toBe('too_large: image is larger than 1048576 bytes.');
  });

  it('never repeats what it refuses', () => {
    for (const body of [{ v: 1, image: { type: 'MARKER', data: 'AAAA' } }, { v: 1, image: { type: 'image/png', data: 'MARKER' } }, { v: 1, image: { MARKER: 1, type: 'image/png' } }, { v: 'MARKER', image: {} }]) {
      expect(refusal(body)).not.toContain('MARKER');
    }
  });
});
