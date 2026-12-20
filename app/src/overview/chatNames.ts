import type { ChatRecord } from '../storage';

/** The other person in a chat once we know who "me" is; both names until then. Names are
 *  shown exactly as exported and never translated. */
export function chatTitle(chat: ChatRecord): string {
  const names = chat.participants.map((p) => p.name);
  if (chat.me) {
    const other = names.find((n) => n !== chat.me);
    if (other) return other;
  }
  return names.join(' · ');
}

/** The first visible character of a name, for the round badge at the start of a row. */
export function initial(name: string): string {
  const first = Array.from(name.trim())[0];
  return first ? first.toLocaleUpperCase() : '?';
}
