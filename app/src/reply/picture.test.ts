import { describe, expect, it } from 'vitest';
import { decodePicture, PICTURE_MAX_FILE, pictureRequest, pictureUrl, plan, TRIM_MAX } from './picture';

// Decoding and drawing need a real browser: tests/replies.mjs does that part (and proves that a
// location stored in the file does not survive). Here: the arithmetic and the refusals.

describe('plan', () => {
  it('keeps a small picture as it is', () => {
    expect(plan(800, 600, { top: 0, bottom: 0 })).toEqual({ sy: 0, sh: 600, w: 800, h: 600 });
  });

  it('scales the longest side down to the limit and keeps the proportions', () => {
    expect(plan(1179, 2556, { top: 0, bottom: 0 })).toEqual({ sy: 0, sh: 2556, w: 723, h: 1568 });
    expect(plan(4000, 1000, { top: 0, bottom: 0 })).toEqual({ sy: 0, sh: 1000, w: 1568, h: 392 });
  });

  it('leaves out what was trimmed, and gives the room to the rest', () => {
    // A tenth off the top (the name and the photo), a fifth off the bottom (the keyboard).
    expect(plan(1000, 2000, { top: 0.1, bottom: 0.2 })).toEqual({ sy: 200, sh: 1400, w: 1000, h: 1400 });
  });

  it('never trims everything away, whatever it is asked', () => {
    for (const trim of [{ top: 1, bottom: 1 }, { top: 0.5, bottom: 0.5 }, { top: 2, bottom: 0 }, { top: -1, bottom: 0.9 }]) {
      const p = plan(500, 1000, trim);
      expect(p.sh).toBeGreaterThanOrEqual(Math.round(1000 * (1 - TRIM_MAX)));
      expect(p.sy).toBeGreaterThanOrEqual(0);
      expect(p.sy + p.sh).toBeLessThanOrEqual(1000);
    }
  });
});

describe('what is refused without looking inside', () => {
  it('an empty file and one far too large for a screenshot', async () => {
    await expect(decodePicture(new Blob([]))).rejects.toMatchObject({ code: 'not-a-picture' });
    const huge = { size: PICTURE_MAX_FILE + 1 } as Blob;
    await expect(decodePicture(huge)).rejects.toMatchObject({ code: 'too-large' });
  });

  it('a file the browser cannot decode', async () => {
    await expect(decodePicture(new Blob(['not a picture'], { type: 'image/png' }))).rejects.toMatchObject({ code: 'not-a-picture' });
  });
});

describe('what is sent is what is shown', () => {
  it('carries the same bytes in the body and on the page', () => {
    const picture = { data: 'AAAA', width: 1, height: 1, bytes: 3 };
    expect(JSON.parse(pictureRequest(picture))).toEqual({ v: 1, image: { type: 'image/jpeg', data: 'AAAA' } });
    expect(pictureUrl(picture)).toBe('data:image/jpeg;base64,AAAA');
  });
});
