import { describe, expect, it } from 'vitest';
import { I18nProvider } from '../i18n';
import { render } from '../test/render';
import { Message } from './Message';

const show = (ui: React.ReactElement) => render(<I18nProvider lang="en">{ui}</I18nProvider>).container;

describe('Message', () => {
  it('says who wrote it and when, and shows the words unchanged', () => {
    const c = show(<Message sender="them" themName="Leo" when="19 Jun 2025 22:04" text={'lost 400\non the match'} why="Touches a serious topic" />);
    expect(c.querySelector('.msg')!.className).toBe('msg msg--them');
    expect(c.querySelector('.msg__meta')!.textContent).toBe('Leo19 Jun 2025 22:04');
    expect(c.querySelector('.msg__text')!.textContent).toBe('lost 400\non the match');
    expect(c.querySelector('.msg__why')!.textContent).toBe('Touches a serious topic');
  });

  it('calls the reader "You" and has no reason line unless given one', () => {
    const c = show(<Message sender="you" themName="Leo" when="x" text="ok" />);
    expect(c.querySelector('.msg')!.className).toBe('msg');
    expect(c.querySelector('.msg__who')!.textContent).toBe('You');
    expect(c.querySelector('.msg__why')).toBeNull();
  });

  it('shows every mask as a mask', () => {
    const c = show(<Message sender="them" themName="Leo" when="x" text="new number its [phone]. photos [link]" />);
    expect(Array.from(c.querySelectorAll('.mask')).map((m) => m.textContent)).toEqual(['[phone]', '[link]']);
    expect(c.querySelector('.msg__text')!.textContent).toBe('new number its [phone]. photos [link]');
  });

  it('marks the quoted words and nothing else', () => {
    const c = show(<Message sender="you" themName="Leo" when="x" text="can you send me the rent part. im serious" quote="Send me the rent" />);
    expect(c.querySelector('mark')!.textContent).toBe('send me the rent');
    expect(c.querySelector('.msg__text')!.textContent).toBe('can you send me the rent part. im serious');
  });

  it('shows the message unmarked when the quote is not in it', () => {
    const c = show(<Message sender="you" themName="Leo" when="x" text="hello" quote="goodbye" />);
    expect(c.querySelector('mark')).toBeNull();
    expect(c.querySelector('.msg__text')!.textContent).toBe('hello');
  });
});
