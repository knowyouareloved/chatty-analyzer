import { useI18n } from '../i18n';
import { cx } from '../ui/cx';
import { findQuote, splitMasks } from './masks';

interface MessageProps {
  sender: 'you' | 'them';
  /** The other person's name as shown on this device. */
  themName: string;
  /** Date (and time) of the message, already formatted. */
  when: string;
  /** The text exactly as it is (or would be) sent, masks included. */
  text: string;
  /** Words to mark inside the text: the part a paragraph quoted. */
  quote?: string;
  /** One quiet line under the text: why this message was picked. */
  why?: string;
}

/**
 * Words from the chat, as written: a stroke in the writer's colour, never a bubble. Masks
 * (`[phone]`, `[email]`, `[link]`) are shown as masks, so it is plain what was replaced.
 */
export function Message({ sender, themName, when, text, quote, why }: MessageProps) {
  const { t } = useI18n();
  const range = quote ? findQuote(text, quote) : null;
  const pieces: { text: string; marked: boolean }[] = range
    ? [
        { text: text.slice(0, range[0]), marked: false },
        { text: text.slice(range[0], range[1]), marked: true },
        { text: text.slice(range[1]), marked: false },
      ]
    : [{ text, marked: false }];
  const body = (run: string) =>
    splitMasks(run).map((part, i) =>
      part.mask ? (
        <span className="mask" key={i}>
          {part.text}
        </span>
      ) : (
        part.text
      ),
    );
  return (
    <div className={cx('msg', sender === 'them' && 'msg--them')}>
      <p className="msg__meta">
        <span className={cx('msg__who', sender)}>{sender === 'you' ? t('common.you') : themName}</span>
        <span>{when}</span>
      </p>
      <p className="msg__text">
        {pieces.map((piece, i) => (piece.text === '' ? null : piece.marked ? <mark key={i}>{body(piece.text)}</mark> : <span key={i}>{body(piece.text)}</span>))}
      </p>
      {why && <p className="msg__why">{why}</p>}
    </div>
  );
}
