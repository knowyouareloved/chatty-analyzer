// Beginnings of pictures, written byte by byte: enough for a check that reads only the header.

const u16 = (n: number) => [n >> 8, n & 255];
const u32 = (n: number) => [...u16(Math.floor(n / 65536)), ...u16(n % 65536)];
const ascii = (text: string) => [...text].map((c) => c.charCodeAt(0));
export const base64 = (bytes: readonly number[] | Uint8Array): string => Buffer.from(bytes as Uint8Array).toString('base64');

export const png = (width: number, height: number, rest: readonly number[] = []): number[] =>
  [0x89, ...ascii('PNG\r\n'), 0x1a, 0x0a, ...u32(13), ...ascii('IHDR'), ...u32(width), ...u32(height), 8, 2, 0, 0, 0, 0, 0, 0, 0, ...rest];

/** One JPEG segment: its marker, its length and its content. */
export const segment = (marker: number, content: readonly number[]): number[] => [0xff, marker, ...u16(content.length + 2), ...content];
const JFIF = segment(0xe0, [...ascii('JFIF\0'), 1, 1, 0, 0, 1, 0, 1, 0, 0]);

/** A JPEG whose picture starts after these segments; `sof` is the marker that starts it. */
export const jpeg = (width: number, height: number, { before = JFIF, sof = 0xc0, rest = [] as readonly number[] } = {}): number[] =>
  [0xff, 0xd8, ...before, ...segment(sof, [8, ...u16(height), ...u16(width), 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]), ...rest];

/** A valid request to read a screenshot the size a phone's becomes in the app. */
export const screenshotRequest = (bytes: readonly number[] = jpeg(723, 1568), type = 'image/jpeg') => ({ v: 1, image: { type, data: base64(bytes) } });
