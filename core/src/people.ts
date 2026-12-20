// Who is in the chat.
import { Counter } from './counter';
import type { Message } from './model';

export interface Participant {
  name: string;
  count: number;
}

/** Everyone who sent a message, most active first; equal counts in order of first message. */
export function participants(messages: readonly Message[]): Participant[] {
  const c = new Counter();
  for (const m of messages) c.add(m.sender);
  return c.mostCommon().map(([name, count]) => ({ name, count }));
}

/** Thrown when a chat does not have two people to compare. */
export class NotTwoPeopleError extends Error {
  readonly people: number;
  constructor(people: number) {
    super('RUMU needs a chat with two people.');
    this.name = 'NotTwoPeopleError';
    this.people = people;
  }
}

/** The two people the statistics are about (Python `_who_keys` plus the `me` swap): the two
 *  most active senders, A first. When `me` is one of them, "me" becomes B so charts read
 *  "them vs you". Any other value of `me` changes nothing. */
export function choosePeople(messages: readonly Message[], me?: string): { A: string; B: string } {
  const top = participants(messages);
  const first = top[0];
  const second = top[1];
  if (!first || !second) throw new NotTwoPeopleError(top.length);
  if (me && me === first.name) return { A: second.name, B: first.name };
  return { A: first.name, B: second.name };
}
