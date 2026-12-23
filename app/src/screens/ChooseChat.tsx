import { useState, type ReactNode } from 'react';
import type { ChatEntry } from '../core';
import type { Choice } from '../flows/bringIn';
import { useI18n } from '../i18n';
import { initial } from '../overview/chatNames';
import { Page } from '../shell/Page';
import { Button } from '../ui/Button';
import { Field } from '../ui/Field';
import { Icon } from '../ui/Icon';

/** From this many chats on, a search field stands above the list. */
export const SEARCH_FROM = 9;

/** For looking up a name as people type it: no capitals, no accents, half or full width alike. */
const plain = (name: string) => name.normalize('NFKD').replace(/\p{M}/gu, '').toLocaleLowerCase();

interface ChooseChatProps {
  choice: Choice;
  /** What went wrong with the one chosen before, if anything. */
  problem: ReactNode;
  onPick: (chat: ChatEntry) => void;
  onCancel: () => void;
}

/** Which chat of the file (PRODUCT.md 10.2). The list was read on this device; only the chat
 *  that is chosen is kept. */
export function ChooseChat({ choice, problem, onPick, onCancel }: ChooseChatProps) {
  const { t, f, join } = useI18n();
  const [query, setQuery] = useState('');
  const { chats, groups, solo } = choice;
  const wanted = plain(query.trim());
  const shown = wanted === '' ? chats : chats.filter((chat) => [chat.name, ...chat.people].some((name) => plain(name).includes(wanted)));

  const meta = (chat: ChatEntry) => {
    const date = f.date(chat.lastIso);
    if (chat.messages === 1 && !chat.more) return t('pick.meta.one', { date });
    // A very long chat is not counted to the end for this list.
    return t('pick.meta', { n: `${f.int(chat.messages)}${chat.more ? '+' : ''}`, date });
  };
  const left = [
    ...(groups > 0 ? [groups === 1 ? t('pick.groups.one') : t('pick.groups', { n: f.int(groups) })] : []),
    ...(solo > 0 ? [solo === 1 ? t('pick.solo.one') : t('pick.solo', { n: f.int(solo) })] : []),
  ];

  return (
    <Page title={t('pick.title')}>
      <div className="stack" style={{ '--gap': 'var(--space-5)' } as React.CSSProperties} data-choose={chats.length}>
        <div className="page-head">
          <h1>{t('pick.title')}</h1>
          <p className="muted">{t('pick.lead', { n: f.int(chats.length) })}</p>
        </div>
        {problem}
        {chats.length >= SEARCH_FROM && <Field label={t('pick.search')} value={query} onChange={setQuery} />}
        {/* Always there, so that a screen reader hears it when it fills. */}
        <p className="muted" role="status" hidden={shown.length > 0}>
          {shown.length === 0 ? t('pick.search.none') : ''}
        </p>
        {shown.length > 0 && (
          <ul className="list">
            {shown.map((chat) => {
              const name = chat.name || chat.people.join(' · ');
              return (
                <li key={chat.id}>
                  <button className="row" type="button" onClick={() => onPick(chat)} data-pick>
                    <span className="row__lead" aria-hidden="true">
                      {initial(name)}
                    </span>
                    <span className="row__body">
                      <span className="row__title">{name}</span>
                      <span className="row__meta num">{meta(chat)}</span>
                    </span>
                    <span className="row__trail">
                      <Icon name="chevron" />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {left.length > 0 && <p className="small muted">{join(...left)}</p>}
        <Button variant="quiet" block onClick={onCancel}>
          {t('common.cancel')}
        </Button>
      </div>
    </Page>
  );
}
