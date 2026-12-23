import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react';
import { checkReading, REPLY_LIMITS, type BeforeLine, type Side } from '../core';
import { useI18n, type Key } from '../i18n';
import { failureOf, NarratorError, NarratorStopped, type NarratorFailure } from '../narrator/client';
import { useShared } from '../native/shared';
import { useAvailability } from '../narrator/useAvailability';
import { useWait, waitWords } from '../narrator/useWait';
import { chatTitle } from '../overview/chatNames';
import { useDesk } from '../reply/DeskContext';
import { decodePicture, encodePicture, pictureRequest, pictureUrl, readable, type Decoded, type Picture, type Trim } from '../reply/picture';
import { failureWords } from '../reply/words';
import { navigate, type Route } from '../router';
import { useServices } from '../services';
import { useSession } from '../session';
import { Page } from '../shell/Page';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';
import { Field } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { Progress } from '../ui/Progress';
import { SegmentedChoice } from '../ui/SegmentedChoice';

const BACK: Route = { name: 'reply', step: 'write' };
/** How much of each end the sliders can cut, in percent: together never more than the module's
 *  own limit, so something is always left to read. */
const CUT_MAX = 40;

type Who = Side | 'unknown';
export interface Row {
  /** Stays with the row while others are removed. */
  key: number;
  sender: Who;
  text: string;
}

/**
 * From the corrected rows to a draft: what they wrote last is the message to answer (a few
 * bubbles in a row are one message), and up to six lines above it are what came before. Lines
 * of the reader's own below it are left out: they are not something to answer.
 */
export function draftFrom(rows: readonly Row[]): { text: string; before: BeforeLine[] } | null {
  const lines = rows.filter((r) => r.text.trim() !== '');
  let end = lines.length;
  while (end > 0 && lines[end - 1]!.sender !== 'them') end--;
  if (end === 0) return null;
  let start = end;
  while (start > 0 && lines[start - 1]!.sender === 'them') start--;
  return {
    text: lines.slice(start, end).map((l) => l.text.trim()).join('\n'),
    before: lines
      .slice(Math.max(0, start - REPLY_LIMITS.before), start)
      .map((l) => ({ sender: l.sender === 'you' ? ('you' as const) : ('them' as const), text: l.text.trim() })),
  };
}

type Stage =
  | { at: 'pick'; problem?: 'bad' | 'none' }
  /** The picture is on the page. Nothing has been sent. */
  | { at: 'show'; stopped?: boolean; failed?: NarratorFailure & { when: number } }
  | { at: 'reading' }
  | { at: 'check' };

/**
 * Reading a screenshot (PRODUCT.md 9.7). The picture itself leaves the device, so it is shown
 * first: decoded, trimmed, scaled down and written again here, and exactly those bytes go,
 * once, when "Send this picture" is pressed. What comes back is text to correct; only the
 * corrected text goes on, and it meets the stop coach like anything that was typed.
 */
export function ReplyPicture() {
  const i18n = useI18n();
  const { t, f } = i18n;
  const { narrator } = useServices();
  const desk = useDesk();
  const session = useSession();
  const chat = session.chats.find((c) => c.id === desk.get().draft.chatId);
  const them = chat ? chatTitle(chat) : t('common.them');
  const { availability, check } = useAvailability('screenshot', true);
  const [stage, setStage] = useState<Stage>({ at: 'pick' });
  const [decoded, setDecoded] = useState<Decoded | null>(null);
  const [trim, setTrim] = useState<Trim>({ top: 0, bottom: 0 });
  /** The picture as it would be sent, and the trim it was written with. While a slider moves,
   *  the one from a moment ago stays on the page and cannot be sent. */
  const [written, setWritten] = useState<{ picture: Picture; trim: Trim } | null>(null);
  const picture = written && written.trim === trim ? written.picture : null;
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState<Key | null>(null);
  const request = useRef<AbortController | null>(null);
  const inputId = useId();

  // Leaving this page abandons a picture on its way and forgets the one shown.
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => () => decoded?.close(), [decoded]);

  useEffect(() => {
    if (!decoded) return;
    // A slider moves many times a second; writing the picture again takes tens of milliseconds.
    const timer = setTimeout(() => {
      try {
        setWritten({ picture: encodePicture(decoded, trim), trim });
      } catch {
        setDecoded(null);
        setStage({ at: 'pick', problem: 'bad' });
      }
    }, 120);
    return () => clearTimeout(timer);
  }, [decoded, trim]);

  async function onPick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (file) await take(file);
  }

  /** The picture that was chosen last: an earlier one that takes longer to open changes nothing. */
  const latest = useRef<Blob | null>(null);

  async function take(file: Blob) {
    // Another one takes the place of the first, also of one that is just being read (the share sheet
    // can hand one over at any time): its answer must not turn up under this one.
    latest.current = file;
    request.current?.abort();
    request.current = null;
    try {
      const next = await decodePicture(file);
      if (latest.current !== file) return next.close();
      setTrim({ top: 0, bottom: 0 });
      setWritten(null);
      setDecoded(next);
      setStage({ at: 'show' });
    } catch {
      if (latest.current !== file) return;
      setDecoded(null);
      setWritten(null);
      setStage({ at: 'pick', problem: 'bad' });
    }
  }

  // A picture that another app shared into RUMU: as if it had been picked here. Without a
  // service to read it, it goes on waiting where it is.
  useShared('image', take, availability === 'ready');

  async function send() {
    if (!narrator || !picture || request.current) return;
    const stop = new AbortController();
    request.current = stop;
    setStage({ at: 'reading' });
    try {
      const { reading } = await narrator.readScreenshot(pictureRequest(picture), stop.signal);
      if (stop.signal.aborted) return;
      const { ok, reading: read } = checkReading(reading);
      if (!ok) throw new NarratorError('unreadable');
      if (read.messages.length === 0) {
        setStage({ at: 'pick', problem: 'none' });
        setDecoded(null);
        return;
      }
      setRows(read.messages.map((m, key) => ({ key, sender: m.sender, text: m.text })));
      setError(null);
      setStage({ at: 'check' });
    } catch (problem) {
      if (request.current !== stop) return;
      if (problem instanceof NarratorStopped || stop.signal.aborted) setStage({ at: 'show', stopped: true });
      else if (problem instanceof NarratorError) {
        setStage({ at: 'show', failed: { when: Date.now(), ...failureOf(problem) } });
      } else setStage({ at: 'show', failed: { code: 'unreadable', when: Date.now() } });
    } finally {
      if (request.current === stop) request.current = null;
    }
  }

  const failed = stage.at === 'show' ? stage.failed : undefined;
  const wait = useWait(failed?.when ?? 0, failed?.retryAfterS);

  const title = stage.at === 'check' ? t('reply.shot.check.title') : stage.at === 'reading' ? t('reply.shot.reading') : t('reply.shot.title');
  const picker = (label: string) => (
    <label className="picker" htmlFor={inputId}>
      <Icon name="image" />
      <span className="picker__title">{label}</span>
      <span className="picker__meta">{t('reply.shot.pick.meta')}</span>
      <input id={inputId} type="file" accept="image/*" onChange={(e) => void onPick(e)} />
    </label>
  );

  if (availability !== 'ready' && stage.at === 'pick') {
    return (
      <Page title={title} back={BACK}>
        <div className="stack" style={{ '--gap': 'var(--space-5)' } as React.CSSProperties} data-picture={availability}>
          <h1>{title}</h1>
          {availability === 'checking' ? (
            <p className="muted" role="status">
              {t('narr.checking')}
            </p>
          ) : (
            <>
              <Banner>{t('reply.off.shot')}</Banner>
              {availability !== 'unset' && (
                <Button block onClick={check}>
                  {t('narr.off.check')}
                </Button>
              )}
            </>
          )}
        </div>
      </Page>
    );
  }

  return (
    <Page title={title} back={BACK}>
      <div className="stack" style={{ '--gap': 'var(--space-5)' } as React.CSSProperties} data-picture={stage.at}>
        <div className="page-head">
          <h1>{title}</h1>
          <p className="muted">{stage.at === 'check' ? t('reply.shot.check.lead') : t('reply.shot.lead')}</p>
        </div>

        {stage.at === 'pick' && (
          <>
            {stage.problem && (
              <Banner tone="bad" title={t(stage.problem === 'none' ? 'reply.shot.none.title' : 'reply.shot.bad.title')}>
                {t(stage.problem === 'none' ? 'reply.shot.none.body' : 'reply.shot.bad.body')}
              </Banner>
            )}
            {picker(t('reply.shot.pick'))}
            <p className="inline-note">
              <Icon name="lock" />
              <span>{t('reply.shot.paste')}</span>
            </p>
          </>
        )}

        {stage.at === 'show' && decoded && (
          <>
            {stage.stopped && <Banner>{t('narr.sending.stopped')}</Banner>}
            {failed && (
              <div data-error={failed.code}>
                <Banner tone="bad" title={t(failureWords(failed).title)}>
                  {t(failureWords(failed).body)}
                </Banner>
              </div>
            )}
            {/* Not the file that was picked: the picture as written again, which is what goes, in
                its place within the whole, so that nothing moves under a finger on a slider. */}
            <div
              className="shot"
              data-ready={picture ? 'true' : undefined}
              style={{ aspectRatio: `${decoded.width} / ${decoded.height}`, '--cut-top': trim.top * 100, '--cut-bottom': trim.bottom * 100 } as React.CSSProperties}
            >
              {written && (
                <img
                  src={pictureUrl(written.picture)}
                  alt={t('reply.shot.alt')}
                  style={{ top: `${written.trim.top * 100}%`, height: `${(1 - written.trim.top - written.trim.bottom) * 100}%` }}
                />
              )}
              <span className="shot__cut shot__cut--top" hidden={trim.top === 0} />
              <span className="shot__cut shot__cut--bottom" hidden={trim.bottom === 0} />
            </div>
            {!readable(decoded, trim) && <Banner>{t('reply.shot.tall')}</Banner>}
            <fieldset className="stack stack--tight">
              <legend className="small muted">{t('reply.shot.trim')}</legend>
              {(['top', 'bottom'] as const).map((end) => (
                <label className="range" key={end}>
                  {t(end === 'top' ? 'reply.shot.trim.top' : 'reply.shot.trim.bottom')}
                  <input
                    type="range"
                    min={0}
                    max={CUT_MAX}
                    step={1}
                    value={Math.round(trim[end] * 100)}
                    aria-valuetext={`${f.int(Math.round(trim[end] * 100))}%`}
                    onChange={(e) => setTrim({ ...trim, [end]: Number(e.currentTarget.value) / 100 })}
                  />
                </label>
              ))}
            </fieldset>
            <ul className="facts">
              <li>
                <Icon name="send" />
                <span>{t('reply.shot.where', { host: narrator ? new URL(narrator.origin).host : '' })}</span>
              </li>
              <li>
                <Icon name="person" />
                <span>{t('reply.shot.other')}</span>
              </li>
              <li>
                <Icon name="no-eye" />
                <span>{t('reply.shot.clean')}</span>
              </li>
            </ul>
            {wait > 0 && (
              <p className="muted num" id="retry-wait">
                {waitWords(wait, i18n)}
              </p>
            )}
            <p className="small muted">{t('reply.shot.paste')}</p>
            <div className="answer">
              <label className="btn file-button">
                {t('reply.shot.change')}
                <input type="file" accept="image/*" onChange={(e) => void onPick(e)} />
              </label>
              <button className="btn" type="button" onClick={() => void send()} disabled={!picture || wait > 0} aria-describedby={wait > 0 ? 'retry-wait' : undefined} data-agree>
                {t('reply.shot.agree')}
              </button>
            </div>
          </>
        )}

        {stage.at === 'reading' && (
          <>
            <Progress label={title} />
            <Button variant="quiet" block onClick={() => request.current?.abort()}>
              {t('narr.sending.stop')}
            </Button>
          </>
        )}

        {stage.at === 'check' && (
          <>
            <ol className="stack" role="list">
              {rows.map((row, i) => {
                const n = f.int(i + 1);
                const change = (patch: Partial<Row>) => {
                  setError(null);
                  setRows((all) => all.map((r) => (r.key === row.key ? { ...r, ...patch } : r)));
                };
                return (
                  <li className="card" key={row.key} data-row={row.sender}>
                    <SegmentedChoice<Who>
                      legend={`${t('reply.shot.who')}: ${t('reply.shot.text', { n })}`}
                      options={[
                        { value: 'them', label: them },
                        { value: 'you', label: t('common.you') },
                        ...(row.sender === 'unknown' ? [{ value: 'unknown' as const, label: t('reply.shot.who.unknown') }] : []),
                      ]}
                      value={row.sender}
                      onChange={(sender) => change({ sender })}
                    />
                    <Field label={t('reply.shot.text', { n })} value={row.text} onChange={(text) => change({ text })} multiline words rows={2} />
                    <button className="quiet-link" type="button" onClick={() => setRows((all) => all.filter((r) => r.key !== row.key))}>
                      <Icon name="trash" />
                      {t('reply.shot.remove', { n })}
                    </button>
                  </li>
                );
              })}
            </ol>
            <p className="small muted">{t('reply.shot.last')}</p>
            {error && (
              <p className="field__error" role="alert">
                {t(error)}
              </p>
            )}
            <Button
              variant="primary"
              block
              onClick={() => {
                if (rows.some((r) => r.sender === 'unknown' && r.text.trim() !== '')) return setError('reply.shot.who.pick');
                const draft = draftFrom(rows);
                if (!draft) return setError('reply.shot.nothem');
                desk.edit(draft);
                navigate(BACK);
              }}
            >
              {t('reply.shot.use')}
            </Button>
          </>
        )}
      </div>
    </Page>
  );
}
