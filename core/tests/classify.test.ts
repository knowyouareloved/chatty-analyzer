import { describe, expect, it } from 'vitest';
import { classify } from '../src/whatsapp';

describe('classify (Python _classify)', () => {
  it('marks media placeholders from both phones', () => {
    expect(classify('<Media omitted>')).toBe('media');
    expect(classify('\u200eimage omitted')).toBe('media');
    expect(classify('\u200esticker omitted')).toBe('media');
    expect(classify('<attached: 00000042-PHOTO-2024-11-09.jpg>')).toBe('media');
    expect(classify('GIF OMITTED')).toBe('media');
  });
  it('marks calls, deleted messages and the encryption notice', () => {
    expect(classify('\u200eVoice call, \u200e12 min')).toBe('call');
    expect(classify('Missed video call')).toBe('call');
    expect(classify('Group call')).toBe('call');
    expect(classify('This message was deleted')).toBe('deleted');
    expect(classify('You deleted this message')).toBe('deleted');
    expect(classify('\u200eMessages and calls are end-to-end encrypted. Only people in this chat can read them.')).toBe('system');
  });
  it('checks in the reference order, so "omitted" wins over everything', () => {
    expect(classify('i omitted the voice call part')).toBe('media');
    expect(classify('the video call about end-to-end encrypted apps')).toBe('call');
  });
  it('ignores left-to-right marks inside the words', () => {
    expect(classify('voice\u200e call')).toBe('call');
  });
  it('calls everything else text, including Spanish placeholders the reference does not know', () => {
    expect(classify('hola')).toBe('text');
    expect(classify('<Multimedia omitido>')).toBe('text');
    expect(classify('')).toBe('text');
  });
});
