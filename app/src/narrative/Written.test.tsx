import { act } from 'react';
import { describe, expect, it } from 'vitest';
import { I18nProvider } from '../i18n';
import type { Language, NarrativeRecord } from '../storage';
import { narrativeRecord } from '../storage/fixtures.test-util';
import { render } from '../test/render';
import { reasonCounts, Written } from './Written';

const show = (record: NarrativeRecord, lang: Language = 'en') =>
  render(
    <I18nProvider lang={lang}>
      <Written record={record} themName="Maya Ortiz" />
    </I18nProvider>,
  ).container;

function open(details: Element) {
  act(() => {
    (details as HTMLDetailsElement).open = true;
    details.dispatchEvent(new Event('toggle'));
  });
}

describe('written report', () => {
  it('says first that an AI wrote it and that RUMU checked it', () => {
    const c = show(narrativeRecord('one'));
    const banner = c.querySelector('.banner')!;
    expect(banner.getAttribute('role')).toBe('status');
    expect(banner.querySelector('p')!.textContent).toBe('An AI wrote this. RUMU matched the numbers and quotes in it to your chat.');
    expect(banner.compareDocumentPosition(c.querySelector('.prose')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('shows the sections in the fixed order under RUMU\'s own headings, with the model\'s text', () => {
    const c = show(narrativeRecord('one'));
    expect(Array.from(c.querySelectorAll('.prose h2')).map((h) => h.textContent)).toEqual(['In short', 'The warmth', 'To close']);
    expect(c.querySelector('[data-section="summary"] .para > p')!.textContent).toBe('There are 3 messages in this chat.');
  });

  it('puts the safety section first, whatever order the model used', () => {
    const record = narrativeRecord('one');
    record.narrative.sections.push({ id: 'safety', paragraphs: [{ text: 'Money came up.', claims: [{ kind: 'quote', excerpt: 'm0', text: 'hiii', by: 'them' }] }] });
    const c = show(record);
    expect(c.querySelector('.prose h2')!.textContent).toBe('To take seriously');
  });

  it('lets each paragraph show the number it rests on, by its plain name and value', () => {
    const c = show(narrativeRecord('one'));
    const rests = c.querySelector('[data-section="summary"] details.rests')!;
    expect(rests.querySelector('summary')!.textContent).toBe('What this rests on');
    expect(rests.querySelector('.label')!.textContent).toBe('From your numbers');
    const claim = rests.querySelector('.claim')!;
    expect(claim.getAttribute('data-path')).toBe('totals.messages');
    expect(claim.querySelector('.claim__name')!.textContent).toBe('Messages in total');
    expect(claim.querySelector('.claim__value')!.textContent).toBe('3');
    open(rests);
    expect(rests.querySelector('summary')!.textContent).toBe('Hide');
  });

  it('shows a quote inside the message it came from, with the quoted words marked', () => {
    const record = narrativeRecord('one');
    record.narrative.sections[1]!.paragraphs[0]!.claims = [{ kind: 'quote', excerpt: 'm2', text: 'call me', by: 'them' }];
    const rests = show(record).querySelector('[data-section="warmth"] details.rests')!;
    expect(rests.querySelector('.label')!.textContent).toBe('From your chat');
    expect(rests.querySelector('.msg__meta')!.textContent).toBe('Maya Ortiz11 Jan 2025');
    expect(rests.querySelector('.msg__text')!.textContent).toBe('pasta? call me on [phone]');
    expect(rests.querySelector('mark')!.textContent).toBe('call me');
    expect(rests.querySelector('.mask')!.textContent).toBe('[phone]');
  });

  it('says a closing thought makes no claim instead of offering an empty list', () => {
    const closing = show(narrativeRecord('one')).querySelector('[data-section="closing"]')!;
    expect(closing.querySelector('details')).toBeNull();
    expect(closing.querySelector('.para > p.small')!.textContent).toBe('A closing thought. It makes no claim about your chat.');
  });

  it('does not mention withheld paragraphs when there were none', () => {
    const c = show(narrativeRecord('one'));
    expect(c.querySelector('[data-withheld]')).toBeNull();
    expect(c.textContent).not.toContain('withheld');
  });

  it('says above the text how many paragraphs were withheld, and why, with counts', () => {
    const c = show(
      narrativeRecord('one', {
        rejected: [
          { section: 'rhythm', index: 0, reason: 'stat-wrong' },
          { section: 'warmth', index: 1, reason: 'quote-not-found' },
          { section: 'balance', index: 0, reason: 'stat-wrong' },
        ],
      }),
    );
    const line = c.querySelector('[data-withheld]')!;
    expect(line.textContent).toBe('3 paragraphs were withheld because they could not be checked against your chat.');
    expect(line.compareDocumentPosition(c.querySelector('.prose')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const why = c.querySelector('.banner details')!;
    expect(why.querySelector('summary')!.textContent).toBe('Why they were withheld');
    expect(Array.from(why.querySelectorAll('li')).map((li) => li.textContent)).toEqual([
      'Got a number wrong: 2',
      'Quoted words that are not in the messages: 1',
    ]);
  });

  it('has words for a number given to the wrong person and a message given to the wrong writer', () => {
    const c = show(
      narrativeRecord('one', {
        rejected: [
          { section: 'balance', index: 0, reason: 'stat-wrong-person' },
          { section: 'warmth', index: 0, reason: 'quote-wrong-speaker' },
        ],
      }),
    );
    expect(Array.from(c.querySelectorAll('.banner li')).map((li) => li.textContent)).toEqual([
      'Gave one person’s number to the other: 1',
      'Said the wrong person wrote a message: 1',
    ]);
  });

  it('names the writer of a quoted message from the message that was sent, not from the claim', () => {
    const record = narrativeRecord('one');
    // A stored claim that disagrees with its excerpt must not change who is shown as the writer.
    record.narrative.sections[1]!.paragraphs[0]!.claims = [{ kind: 'quote', excerpt: 'm0', text: 'hiii', by: 'you' }];
    const rests = show(record).querySelector('[data-section="warmth"] details.rests')!;
    expect(rests.querySelector('.msg__who')!.textContent).toBe('Maya Ortiz');
    expect(rests.querySelector('.msg')!.className).toBe('msg msg--them');
  });

  it('uses the singular for one', () => {
    const c = show(narrativeRecord('one', { rejected: [{ section: 'rhythm', index: 0, reason: 'no-claim' }] }));
    expect(c.querySelector('[data-withheld]')!.textContent).toBe('1 paragraph was withheld because it could not be checked against your chat.');
  });

  it('ends by saying what is checked and what is not', () => {
    const c = show(narrativeRecord('one'));
    expect(c.querySelector('.prose + p')!.textContent).toBe('The numbers and quotes are checked. What the AI reads into them is not, and it can be wrong.');
  });

  it('marks the model\'s text with its own language and frames it in the reader\'s', () => {
    const c = show(narrativeRecord('one'), 'ja');
    expect(c.querySelector('.para > p')!.getAttribute('lang')).toBe('en');
    expect(c.querySelector('.prose h2')!.textContent).toBe('ひとことで言うと');
    expect(c.querySelector('.prose h2')!.closest('[lang]')).toBe(document.documentElement);
  });
});

describe('reasonCounts', () => {
  it('counts each reason once, in a fixed order', () => {
    expect(reasonCounts([{ reason: 'forbidden' }, { reason: 'shape' }, { reason: 'forbidden' }])).toEqual([
      { reason: 'shape', count: 1 },
      { reason: 'forbidden', count: 2 },
    ]);
  });
});
