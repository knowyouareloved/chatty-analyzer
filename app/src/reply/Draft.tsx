import { useState } from 'react';
import type { ReplyBasis, ReplyOption, ReplyRequest } from '../core';
import { useI18n } from '../i18n';
import { useServices } from '../services';
import type { ReplyRecord } from '../storage';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { EvidenceList, Masked, MomentView, styleLines } from './Parts';

/** One thing a draft rests on, looked up in the request that was sent, never in what the
 *  model says about it. */
function Basis({ basis, request, name }: { basis: ReplyBasis; request: ReplyRequest; name: string }) {
  const i18n = useI18n();
  const { t, f } = i18n;
  switch (basis.kind) {
    case 'moment': {
      const moment = request.moments?.find((m) => m.id === basis.id);
      return (
        <li data-basis="moment">
          <p className="label">{moment ? t('reply.basis.moment', { date: f.date(moment.iso) }) : t('reply.basis.gone')}</p>
          {moment && <MomentView moment={moment} name={name} />}
        </li>
      );
    }
    case 'evidence': {
      const evidence = request.evidence?.filter((e) => e.id === basis.id) ?? [];
      return (
        <li data-basis="evidence">
          <p className="label">{t('reply.basis.evidence')}</p>
          <EvidenceList evidence={evidence} name={name} />
        </li>
      );
    }
    case 'style':
      return (
        <li data-basis="style">
          <p className="label">{t('reply.basis.style')}</p>
          {request.style && (
            <ul className="part__list">
              {styleLines(request.style, i18n, basis.fact).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
        </li>
      );
    case 'incoming':
      return (
        <li data-basis="incoming">
          <p className="label">{t('reply.basis.incoming')}</p>
          <p className="quoted">
            {t('reply.quote', { text: basis.text })}
          </p>
        </li>
      );
    case 'note':
      return (
        <li data-basis="note">
          <p className="label">{t('reply.basis.note')}</p>
          {request.note !== undefined && (
            <p className="quoted">
              <Masked text={request.note} />
            </p>
          )}
        </li>
      );
  }
}

type Copied = 'no' | 'yes' | 'failed';

/** Put text on the clipboard. False when the browser refuses. */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

interface DraftProps {
  option: ReplyOption;
  record: ReplyRecord;
  name: string;
  /** 1, 2, 3: only for the names of its buttons, so that a list of them can be told apart. */
  number: number;
  /** The record with the thumb changed. */
  onRecord: (record: ReplyRecord) => void;
}

/** One suggested reply (PRODUCT.md 9.6): the text, why, what it rests on, and what can be done
 *  with it. Copy puts it on the clipboard and nowhere else; RUMU never sends to anyone. */
export function Draft({ option, record, name, number, onRecord }: DraftProps) {
  const { t } = useI18n();
  const { storage, shell } = useServices();
  const [copied, setCopied] = useState<Copied>('no');
  const thumb = record.feedback.find((entry) => entry.text === option.text);

  async function copy() {
    const ok = await copyText(option.text);
    setCopied(ok ? 'yes' : 'failed');
    if (!ok) return;
    shell.tap('light');
    onRecord({ ...record, copied: [...record.copied.filter((x) => x !== option.text), option.text] });
    await storage.setReplyCopied(record.id, option.text).catch(() => undefined);
  }

  async function vote(up: boolean) {
    // Pressing the same one again takes it back.
    const feedback = thumb?.up === up ? null : { text: option.text, vibe: record.request.vibe, up, at: new Date().toISOString() };
    const local: ReplyRecord = { ...record, feedback: [...record.feedback.filter((entry) => entry.text !== option.text), ...(feedback ? [feedback] : [])] };
    onRecord(local);
    await storage.setReplyFeedback(record.id, option.text, feedback).catch(() => undefined);
  }

  return (
    <li className="card draft" data-draft={number}>
      <p className="draft__text" lang={record.request.replyLang}>
        {option.text}
      </p>
      <p className="draft__why" lang={record.request.lang}>
        {option.why}
      </p>
      <details className="rests">
        <summary>
          {t('rests.show')}
          <Icon name="chevron" />
        </summary>
        <ul className="rests__body stack">
          {option.basis.map((basis, i) => (
            <Basis key={i} basis={basis} request={record.request} name={name} />
          ))}
        </ul>
      </details>
      {record.copied.includes(option.text) && copied === 'no' && (
        <p className="pressed-by">
          <Icon name="check" />
          {t('history.copied')}
        </p>
      )}
      <div className="draft__actions">
        <Button small onClick={() => void copy()}>
          <Icon name={copied === 'yes' ? 'check' : 'copy'} />
          {t('reply.options.copy')}
        </Button>
        <button className="btn btn--small toggle" type="button" aria-pressed={thumb?.up === true} onClick={() => void vote(true)}>
          {t('reply.options.up')}
        </button>
        <button className="btn btn--small toggle" type="button" aria-pressed={thumb?.up === false} onClick={() => void vote(false)}>
          {t('reply.options.down')}
        </button>
      </div>
      <div role="status" className="small muted draft__status">
        {copied !== 'no' && <p>{t(copied === 'yes' ? 'reply.options.copied' : 'reply.options.copy.fail')}</p>}
        {thumb && <p>{t('reply.options.noted')}</p>}
      </div>
    </li>
  );
}
