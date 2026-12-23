import { describe, expect, it } from 'vitest';
import type { Known } from '../flows/bringIn';
import { pack } from '../engine/compact';
import { chatRecord, sampleMessages, statsFixture } from '../storage/fixtures.test-util';
import { renderScreen } from '../test/app';
import { KnownChat } from './KnownChat';

function show(merged: Partial<Known['merged']>) {
  const known = {
    stored: chatRecord('one', { me: 'Leo Brandt', meAnswered: true }),
    read: {} as Known['read'],
    merged: { messages: pack(sampleMessages), participants: [], stats: statsFixture(), flags: [], added: 1200, already: 3, changed: 0, clockShift: 0, datesTurned: false, ...merged },
  } satisfies Known;
  const nothing = () => undefined;
  return renderScreen(<KnownChat known={known} busy={false} onUpdate={nothing} onKeep={nothing} onCancel={nothing} />).container.textContent!;
}

describe('the question about a newer export', () => {
  it('names the person and says what would be added', () => {
    const text = show({});
    expect(text).toContain('your chat with \u2068Maya Ortiz\u2069');
    expect(text).toContain('New messages: 1,200. Already here: 3.');
    for (const other of ['Edited or deleted since', 'time zones', 'wrong way round']) expect(text).not.toContain(other);
  });

  it('says what else an update changes, only when it does', () => {
    expect(show({ changed: 2 })).toContain('Edited or deleted since: 2.');
    expect(show({ clockShift: 480 })).toContain('The two exports come from different time zones.');
    expect(show({ datesTurned: true })).toContain('days and months were read the wrong way round. Updating puts them right.');
  });
});
