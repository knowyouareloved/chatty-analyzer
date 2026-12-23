import { useId, type ReactNode } from 'react';
import { REPLY_LIMITS, STYLE_FACTS, type Evidence, type Moment, type ReplyPart, type ReplyRequest, type SentStyle, type SentThem, type StyleFact } from '../core';
import { useI18n, type I18n } from '../i18n';
import { Message } from '../narrative/Message';
import { splitMasks } from '../narrative/masks';
import { Icon } from '../ui/Icon';
import type { Out } from './parts';
import { evidenceSentence, TOPIC_WORDS, vibeWords } from './words';

// What a reply request holds, part by part. The preview shows it with a switch on every part
// that can stay behind; the answer and the history show the same thing without switches. Both
// render the request object itself and nothing else.

/** An on / off switch: a real checkbox. The words beside it say where the part goes; its name
 *  for a screen reader or a voice command stays "Send this: <part>". */
export function Switch({ on, onChange, label, name }: { on: boolean; onChange: (on: boolean) => void; label: string; name?: string }) {
  return (
    <label className="switch">
      <span aria-hidden={name ? true : undefined}>{label}</span>
      <input type="checkbox" role="switch" checked={on} aria-label={name} onChange={(e) => onChange(e.currentTarget.checked)} />
    </label>
  );
}

/** Words as they would be sent, with the masks shown as masks. */
export function Masked({ text }: { text: string }) {
  return (
    <>
      {splitMasks(text).map((piece, i) => (piece.mask ? <span className="mask" key={i}>{piece.text}</span> : piece.text))}
    </>
  );
}

/** Shares as whole percentages that still add up to what they add up to: what rounding down
 *  leaves over goes to the largest remainders (89% and 12% is not a chat). */
export function wholeShares(shares: readonly number[]): number[] {
  const exact = shares.map((s) => s * 100);
  const down = exact.map(Math.floor);
  let left = Math.round(exact.reduce((a, b) => a + b, 0)) - down.reduce((a, b) => a + b, 0);
  const order = exact.map((x, i) => ({ i, rest: x - Math.floor(x) })).sort((a, b) => b.rest - a.rest || a.i - b.i);
  for (const { i } of order) if (left-- > 0) down[i]!++;
  return down;
}

function languages(langs: SentStyle['langs'], { f }: I18n): string {
  const codes = ['en', 'es', 'ja'] as const;
  const whole = wholeShares(codes.map((code) => langs[code]));
  return f.list(
    codes
      .map((code, i) => ({ code, n: whole[i]! }))
      .filter(({ n }) => n > 0)
      .sort((a, b) => b.n - a.n)
      .map(({ code, n }) => `${f.language(code)} ${f.percent(n / 100)}`),
  );
}

/** How the reader writes, one line per fact that is there; or the line of one fact. */
export function styleLines(style: SentStyle, i18n: I18n, only?: StyleFact): string[] {
  const { t, f } = i18n;
  const { length, emoji, laugh } = style;
  const langs = languages(style.langs, i18n);
  const { none, period, question, exclamation, other } = style.ending;
  const [bare, a, b, c, d] = wholeShares([none, period, question, exclamation, other]).map(f.int);
  const lines: Record<StyleFact, string | null> = {
    length: t('reply.style.length', { n: f.int(length.median), low: f.int(length.low), high: f.int(length.high) }),
    emoji: emoji.share === 0 || emoji.top.length === 0 ? t('reply.style.emoji.none') : t('reply.style.emoji', { n: f.whole(emoji.share), list: emoji.top.join(' ') }),
    capitals: style.capitals === null ? null : t('reply.style.capitals', { n: f.whole(style.capitals) }),
    ending: t('reply.style.ending', { n: bare! }),
    laugh: laugh.share === 0 || laugh.top === null ? t('reply.style.laugh.none') : t('reply.style.laugh', { n: f.whole(laugh.share), word: laugh.top }),
    opener: style.openers.length === 0 ? null : t('reply.style.opener', { list: f.list(style.openers) }),
    phrase: style.phrases.length === 0 ? null : t('reply.style.phrase', { list: f.list(style.phrases) }),
    lang: langs ? t('reply.style.lang', { list: langs }) : null,
    formality: style.formality === null ? null : t('reply.style.formality', { n: f.whole(style.formality) }),
  };
  if (only) return lines[only] === null ? [] : [lines[only]];
  return STYLE_FACTS.flatMap((fact) => {
    const line = lines[fact];
    if (line === null) return [];
    return fact === 'ending' && none < 1 ? [line, t('reply.style.ending.marks', { a: a!, b: b!, c: c!, d: d! })] : [line];
  });
}

/** How the other person writes: numbers only. */
export function themLines(them: SentThem, i18n: I18n): string[] {
  const { t, f } = i18n;
  const lines = [t('reply.style.length', { n: f.int(them.length.median), low: f.int(them.length.low), high: f.int(them.length.high) })];
  lines.push(them.emoji === 0 ? t('reply.style.emoji.none') : t('reply.style.emoji.share', { n: f.whole(them.emoji) }));
  const langs = languages(them.langs, i18n);
  if (langs) lines.push(t('reply.style.lang', { list: langs }));
  if (them.replyMedianMin !== null) {
    const { value, unit } = f.duration(them.replyMedianMin, { min: t('unit.min') });
    lines.push(t('reply.style.reply', { time: f.amount(value, unit) }));
  }
  return lines;
}

function Lines({ lines }: { lines: readonly string[] }) {
  return (
    <ul className="part__list">
      {lines.map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>
  );
}

/** Counts from the chat: each with its other half and its range, and what they are not. */
export function EvidenceList({ evidence, name }: { evidence: readonly Evidence[]; name: string }) {
  const { t, f } = useI18n();
  return (
    <>
      <ul className="part__list">
        {evidence.map((e) => {
          const { key, params } = evidenceSentence(e, name, f);
          return (
            <li key={e.id} data-evidence={e.id}>
              {t(key, params)}
              {/* A range from 100% to 100% says nothing the counts do not. */}
              {f.whole(e.low) !== f.whole(e.high) && (
                <>
                  {' '}
                  <span className="small muted">{t('reply.ev.range', { of: f.int(e.of), low: f.whole(e.low), high: f.whole(e.high) })}</span>
                </>
              )}
            </li>
          );
        })}
      </ul>
      <p className="small muted">{t('reply.ev.note')}</p>
    </>
  );
}

/** One earlier moment: what they wrote, what the reader answered, and when they wrote again. */
export function MomentView({ moment, name, children }: { moment: Moment; name: string; children?: ReactNode }) {
  const { t, f } = useI18n();
  const back = moment.backMin === null ? null : f.duration(moment.backMin, { min: t('unit.min') });
  const when = f.dateTime(moment.iso);
  return (
    <div className="moment" data-moment={moment.id}>
      <Message sender="them" themName={name} when={when} text={moment.them} />
      <Message sender="you" themName={name} when="" text={moment.you} />
      <p className="small muted" data-back={moment.backMin ?? 'none'}>
        {moment.backMin === 0 ? t('reply.send.moment.back.now') : back ? t('reply.send.moment.back', { time: f.amount(back.value, back.unit) }) : t('reply.send.moment.noback')}
      </p>
      {children}
    </div>
  );
}

interface PartCardProps {
  part: string;
  title: string;
  meta?: string;
  /** Absent: this part has no switch (their message, or a view of something already sent). */
  on?: boolean;
  onChange?: (on: boolean) => void;
  children: ReactNode;
}

function PartCard({ part, title, meta, on = true, onChange, children }: PartCardProps) {
  const { t } = useI18n();
  const id = useId();
  return (
    <section className="card part" aria-labelledby={id} data-part={part} data-off={on ? undefined : 'true'}>
      <div className="part__head">
        <h2 className="card__title" id={id}>
          {title}
        </h2>
        {onChange && <Switch on={on} onChange={onChange} label={on ? t('reply.send.include') : t('reply.send.off')} name={`${t('reply.send.include')}: ${title}`} />}
      </div>
      {on && (
        <>
          {meta && <p className="small muted">{meta}</p>}
          {children}
        </>
      )}
    </section>
  );
}

interface RequestPartsProps {
  /** Everything that could be sent. */
  request: ReplyRequest;
  /** The other person's name as shown on this device; it is never in the request. */
  name: string;
  /** With both of these the parts have switches. */
  out?: Out;
  onOut?: (out: Out) => void;
}

const toggled = <T,>(list: readonly T[], item: T, inList: boolean): T[] => (inList ? [...list.filter((x) => x !== item), item] : list.filter((x) => x !== item));

export function RequestParts({ request, name, out, onOut }: RequestPartsProps) {
  const i18n = useI18n();
  const { t, f } = i18n;
  const card = (part: ReplyPart) => ({
    part,
    on: !out?.parts.includes(part),
    ...(out && onOut ? { onChange: (on: boolean) => onOut({ ...out, parts: toggled(out.parts, part, !on) }) } : {}),
  });
  const { style, them, before, moments, evidence, slang, avoid, note, care } = request;
  const topics = (care ?? []).flatMap((topic) => (TOPIC_WORDS[topic] ? [t(TOPIC_WORDS[topic])] : []));

  return (
    <>
      <PartCard part="incoming" title={t('reply.options.to')}>
        <Message sender="them" themName={name} when="" text={request.incoming.text} />
      </PartCard>

      {topics.length > 0 && (
        <p className="inline-note" data-part="care">
          <Icon name="notice" />
          <span>{t('reply.send.care', { topics: f.list(topics) })}</span>
        </p>
      )}

      {note !== undefined && (
        <PartCard {...card('note')} title={t('reply.send.note')}>
          <p className="quoted">
            <Masked text={note} />
          </p>
        </PartCard>
      )}

      {before !== undefined && (
        <PartCard {...card('before')} title={t('reply.send.before')}>
          <div className="stack">
            {before.map((line, i) => (
              <Message key={line.id ?? i} sender={line.sender} themName={name} when={line.iso ? f.dateTime(line.iso) : ''} text={line.text} />
            ))}
          </div>
        </PartCard>
      )}

      {moments !== undefined && (
        <PartCard {...card('moments')} title={t('reply.send.moments')} meta={t('reply.send.moments.meta')}>
          <div className="stack">
            {moments.map((moment) => {
              const on = !out?.moments.includes(moment.id);
              const label = t('reply.send.moment', { date: f.date(moment.iso) });
              const control = out && onOut && <Switch on={on} label={label} onChange={(next) => onOut({ ...out, moments: toggled(out.moments, moment.id, !next) })} />;
              return on ? (
                <MomentView key={moment.id} moment={moment} name={name}>
                  {control}
                </MomentView>
              ) : (
                <div className="moment moment__off" key={moment.id} data-moment-off={moment.id}>
                  {control}
                </div>
              );
            })}
          </div>
        </PartCard>
      )}

      {style !== undefined && (
        <PartCard {...card('style')} title={t('reply.send.style')} meta={t('reply.send.style.meta', { n: f.int(style.messages) })}>
          <Lines lines={styleLines(style, i18n)} />
        </PartCard>
      )}

      {them !== undefined && (
        <PartCard {...card('them')} title={t('reply.send.them')} meta={t('reply.send.them.meta', { n: f.int(them.messages) })}>
          <Lines lines={themLines(them, i18n)} />
        </PartCard>
      )}

      {evidence !== undefined && (
        <PartCard {...card('evidence')} title={t('reply.send.evidence')}>
          <EvidenceList evidence={evidence} name={name} />
        </PartCard>
      )}

      {slang !== undefined && (
        <PartCard {...card('slang')} title={t('reply.send.slang')} meta={t('reply.send.slang.meta', { date: f.month(slang.date.slice(0, 7)) })}>
          <Lines lines={slang.entries.map((entry) => `${entry.term}: ${entry.meaning}`)} />
        </PartCard>
      )}

      {avoid !== undefined && (
        <PartCard {...card('avoid')} title={t('reply.send.avoid')} meta={t('reply.send.avoid.meta')}>
          <Lines lines={avoid} />
        </PartCard>
      )}

      <p className="small muted" data-part="settings">
        {t('reply.send.settings', {
          lang: f.language(request.replyLang),
          vibe: t(vibeWords(request.vibe, style !== undefined).title),
          why: f.language(request.lang),
        })}
      </p>
    </>
  );
}

/** The request as the text that is sent, laid out over lines. Scrollable from the keyboard. */
export function RawRequest({ request }: { request: ReplyRequest }) {
  const { t } = useI18n();
  return (
    <details className="rests" data-raw>
      <summary>
        {t('reply.send.raw')}
        <Icon name="chevron" />
      </summary>
      <pre className="raw" tabIndex={0} role="group" lang="en" aria-label={t('reply.send.raw')}>
        {JSON.stringify(request, null, 2)}
      </pre>
    </details>
  );
}

export const MOMENTS_MAX = REPLY_LIMITS.moments;
