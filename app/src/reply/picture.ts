// A screenshot, made ready on this device BEFORE anyone is asked anything: decoded, trimmed,
// scaled down and written again as a new JPEG. What the user sees is that new picture, and its
// bytes are the ones that are sent. Drawing it again also leaves behind everything that was in
// the file but not in the picture: where and when it was taken, the device, a thumbnail of the
// part that was cropped off.

/** The longest side of what is sent. Enough to read a phone's screenshot, no more. */
export const PICTURE_MAX_SIDE = 1568;
/** The backend takes 1 MiB; staying under it here means "too large" is never the answer. */
export const PICTURE_MAX_BYTES = 900 * 1024;
/** Larger files are refused unread: no phone writes a screenshot of 40 MB. */
export const PICTURE_MAX_FILE = 40 * 1024 * 1024;
/** Sides the backend accepts at least. */
export const PICTURE_MIN_SIDE = 32;
/** The most that can be trimmed off top and bottom together, so that something is left. */
export const TRIM_MAX = 0.8;

/** How much to leave out, as shares (0 to 1) of the picture's height. */
export interface Trim {
  top: number;
  bottom: number;
}

export interface Picture {
  /** The JPEG, as the body carries it: base64 with no "data:" in front. */
  data: string;
  width: number;
  height: number;
  bytes: number;
}

export type PictureProblem = 'not-a-picture' | 'too-large';
export class PictureError extends Error {
  constructor(readonly code: PictureProblem) {
    super(`picture: ${code}`);
    this.name = 'PictureError';
  }
}

/** A decoded picture that can be drawn: an ImageBitmap, or an <img> where there is none. */
export interface Decoded {
  source: CanvasImageSource;
  width: number;
  height: number;
  close(): void;
}

/** The part of the source to keep, and the size to draw it at. Whole pixels. */
export function plan(width: number, height: number, trim: Trim, maxSide = PICTURE_MAX_SIDE): { sy: number; sh: number; w: number; h: number } {
  const top = Math.min(Math.max(trim.top, 0), TRIM_MAX);
  const bottom = Math.min(Math.max(trim.bottom, 0), TRIM_MAX - top);
  const sy = Math.round(height * top);
  const sh = Math.max(1, Math.round(height * (1 - top - bottom)));
  const scale = Math.min(1, maxSide / Math.max(width, sh));
  return { sy, sh, w: Math.max(1, Math.round(width * scale)), h: Math.max(1, Math.round(sh * scale)) };
}

/** Under this width a phone's text is a blur: a long scrolling screenshot scaled to fit. */
const READABLE_WIDTH = 320;

/** Will the text still be legible once the picture has been scaled down to what is sent? */
export function readable(decoded: Pick<Decoded, 'width' | 'height'>, trim: Trim): boolean {
  const { w } = plan(decoded.width, decoded.height, trim);
  return w >= Math.min(READABLE_WIDTH, decoded.width);
}

/** Sizes and qualities to try, best first, until the file is small enough. */
const TRIES: readonly { side: number; quality: number }[] = [
  { side: PICTURE_MAX_SIDE, quality: 0.85 },
  { side: PICTURE_MAX_SIDE, quality: 0.7 },
  { side: 1280, quality: 0.7 },
  { side: 1024, quality: 0.6 },
];

export async function decodePicture(file: Blob): Promise<Decoded> {
  if (file.size > PICTURE_MAX_FILE) throw new PictureError('too-large');
  if (file.size === 0) throw new PictureError('not-a-picture');
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    if (bitmap.width < PICTURE_MIN_SIDE || bitmap.height < PICTURE_MIN_SIDE) {
      bitmap.close();
      throw new PictureError('not-a-picture');
    }
    return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
  } catch {
    throw new PictureError('not-a-picture');
  }
}

/** Trim, scale and write the picture again. The canvas starts white: a transparent PNG would
 *  otherwise turn black in a JPEG and hide dark text. */
export function encodePicture(decoded: Decoded, trim: Trim): Picture {
  const canvas = document.createElement('canvas');
  let last: Picture | null = null;
  for (const { side, quality } of TRIES) {
    const { sy, sh, w, h } = plan(decoded.width, decoded.height, trim, side);
    canvas.width = w;
    canvas.height = h;
    const context = canvas.getContext('2d');
    if (!context) throw new PictureError('not-a-picture');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, w, h);
    context.drawImage(decoded.source, 0, sy, decoded.width, sh, 0, 0, w, h);
    const url = canvas.toDataURL('image/jpeg', quality);
    const prefix = 'data:image/jpeg;base64,';
    if (!url.startsWith(prefix)) throw new PictureError('not-a-picture');
    const data = url.slice(prefix.length);
    const bytes = Math.floor((data.length * 3) / 4) - (data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0);
    last = { data, width: w, height: h, bytes };
    if (bytes <= PICTURE_MAX_BYTES) return last;
  }
  if (!last) throw new PictureError('not-a-picture');
  throw new PictureError('too-large');
}

/** The body of POST /v1/read-screenshot. */
export function pictureRequest(picture: Picture): string {
  return JSON.stringify({ v: 1, image: { type: 'image/jpeg', data: picture.data } });
}

/** What the page shows is the very data that is sent, not the file that was picked. */
export function pictureUrl(picture: Picture): string {
  return `data:image/jpeg;base64,${picture.data}`;
}
