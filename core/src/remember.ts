// A chat is read whole for its style, its evidence and what the stop coach looks for, and then
// asked about again for every message somebody pastes. The answers do not change as long as the
// chat does not, so they are kept with the list of messages, and go when the list goes. A list
// that has grown or shrunk is read again; whoever changes a message in place makes a new list.
import type { Message } from './model';

const kept = new WeakMap<readonly Message[], { length: number; values: Map<string, unknown> }>();

export function remember<T>(messages: readonly Message[], key: string, make: () => T): T {
  let known = kept.get(messages);
  if (known === undefined || known.length !== messages.length) kept.set(messages, (known = { length: messages.length, values: new Map() }));
  if (!known.values.has(key)) known.values.set(key, make());
  return known.values.get(key) as T;
}
