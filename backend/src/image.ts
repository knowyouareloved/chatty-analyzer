// Checks a screenshot before anything is spent on it. The cheap questions come first: how long
// is the text, is it base64 at all, how large would the picture be. Only then is its beginning
// decoded, to see that it is the kind of picture it says it is and how many pixels it has.
// Nothing here looks at, keeps or changes the picture itself.
import { ApiError } from './errors.ts';
import { bad, exactObject, oneOf } from './validate.ts';

export const IMAGE_TYPES = ['image/jpeg', 'image/png'] as const;
export type ImageType = (typeof IMAGE_TYPES)[number];

export const IMAGE_LIMITS = {
  /** The picture itself, decoded. */
  bytes: 1024 * 1024,
  /** The request around it: base64 is a third longer, and the JSON needs a few bytes. */
  bodyBytes: Math.ceil((1024 * 1024) / 3) * 4 + 1024,
  /** Pixels on each side. The app sends at most 1,568 on the long one. */
  minSide: 32,
  maxSide: 2000,
  /** How much of the beginning is decoded to find the size. */
  headBytes: 64 * 1024,
} as const;

/** The body of a request to read a screenshot. */
export interface ScreenshotRequest {
  v: 1;
  image: {
    type: ImageType;
    /** Base64, without the "data:" part in front. */
    data: string;
  };
}

export interface CheckedImage {
  type: ImageType;
  data: string;
  bytes: number;
  width: number;
  height: number;
}

type Size = { width: number; height: number };

const u16 = (b: Uint8Array, at: number): number => ((b[at] ?? 0) << 8) | (b[at + 1] ?? 0);
const u32 = (b: Uint8Array, at: number): number => u16(b, at) * 65536 + u16(b, at + 2);
const startsWith = (b: Uint8Array, bytes: readonly number[], at = 0): boolean => bytes.every((v, i) => b[at + i] === v);

/** A PNG begins with eight fixed bytes and then its header, which begins with the size. */
function pngSize(b: Uint8Array): Size | null {
  const isPng = startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) && startsWith(b, [0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52], 8);
  return isPng && b.length >= 24 ? { width: u32(b, 16), height: u32(b, 20) } : null;
}

/** A JPEG is a list of segments; the one that starts the picture (SOF) holds the size. */
function jpegSize(b: Uint8Array): Size | null {
  if (!startsWith(b, [0xff, 0xd8, 0xff])) return null;
  let at = 2;
  while (at + 9 <= b.length && b[at] === 0xff) {
    const marker = b[at + 1] ?? 0;
    // A segment may be preceded by any number of filling 0xff bytes.
    if (marker === 0xff) { at += 1; continue; }
    // C0 to CF start the picture, except C4, C8 and CC, which are tables.
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) return { width: u16(b, at + 7), height: u16(b, at + 5) };
    const length = u16(b, at + 2);
    // Every segment before the picture has a length of its own two bytes at least.
    if (length < 2 || marker === 0xd9 || marker === 0xda) return null;
    at += 2 + length;
  }
  return null;
}

/** Returns the checked picture, or throws an ApiError the client may read. */
export function checkScreenshot(body: unknown): CheckedImage {
  const o = exactObject(body, 'The body', ['v', 'image']);
  if (o.v !== 1) throw bad('v must be 1.');
  const image = exactObject(o.image, 'image', ['type', 'data']);
  const type = oneOf(image.type, 'image.type', IMAGE_TYPES);
  const { data } = image;
  if (typeof data !== 'string') throw bad('image.data must be text.');
  const padding = data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0;
  const bytes = (data.length / 4) * 3 - padding;
  if (bytes > IMAGE_LIMITS.bytes) throw new ApiError('too_large', `image is larger than ${IMAGE_LIMITS.bytes} bytes.`);
  if (data === '' || data.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) throw bad('image.data must be base64.');

  const head = Uint8Array.from(atob(data.slice(0, Math.ceil(IMAGE_LIMITS.headBytes / 3) * 4)), (c) => c.charCodeAt(0));
  const size = type === 'image/png' ? pngSize(head) : jpegSize(head);
  if (!size) throw bad(`image.data is not a readable ${type}.`);
  const { width, height } = size;
  if (Math.max(width, height) > IMAGE_LIMITS.maxSide) throw new ApiError('too_large', `image has more than ${IMAGE_LIMITS.maxSide} pixels on a side.`);
  if (Math.min(width, height) < IMAGE_LIMITS.minSide) throw bad(`image has fewer than ${IMAGE_LIMITS.minSide} pixels on a side.`);
  return { type, data, bytes, width, height };
}
