import type { ModelStop, Situation } from '../core';

// What the coach said no to, remembered while the app is open and nowhere else. Without it a
// stop has a way round it: take the chat away in which the no was found, or ask the model the
// same thing again until it says something else.
//
// A stop found in the message itself needs no memory: the device finds it again each time.

export type HeldStop = { by: 'device'; situation: Situation } | { by: 'model'; reason: ModelStop };

interface Entry {
  stop: HeldStop;
  /** The chat it was found in or asked for; null for a message from no stored chat. */
  chatId: string | null;
  /** Set once the message field was emptied after a stop for someone's age. */
  emptied?: boolean;
}

/** What is being asked now, after the device found no reason to stop by itself. */
export interface Asked {
  text: string;
  chatId: string | null;
  /** Lines from a screenshot stand before the message. */
  hasBefore: boolean;
}

/** The letters and digits of a message, so that a space or a capital does not make it a new
 *  one. A message of nothing but signs is compared as it is. */
export function sameWords(text: string): string {
  const plain = text.normalize('NFKC').toLowerCase();
  return plain.replace(/[^\p{L}\p{N}]+/gu, '') || plain.trim();
}

export interface Held {
  remember(text: string, chatId: string | null, stop: HeldStop): void;
  /** The stop that still stands for this, if one does. */
  find(asked: Asked): HeldStop | null;
  /** The message field was emptied, or filled from a new screenshot. */
  emptied(): void;
  /** The chat was deleted, and what was read in it goes too. No chat named: everything. */
  forget(chatId?: string): void;
}

export function createHeld(): Held {
  const byText = new Map<string, Entry>();
  /** They wrote that they are under 18. That is about the person, not about one message. */
  let minor: Entry | null = null;

  return {
    remember(text, chatId, stop) {
      const reason = stop.by === 'model' ? stop.reason : stop.situation.reason;
      const found = stop.by === 'model' ? 'model' : stop.situation.where;
      if (reason === 'minor') minor = { stop, chatId };
      if (found === 'model' || found === 'chat' || found === 'before') byText.set(sameWords(text), { stop, chatId });
    },

    find({ text, chatId, hasBefore }) {
      // The same chat was just read again and nothing was found: it changed, or "you" did.
      if (minor?.stop.by === 'device' && minor.stop.situation.where === 'chat' && minor.chatId === chatId) minor = null;
      // (Without a stored chat there is no telling who it is: an emptied field is a new start.)
      if (minor?.emptied && (minor.chatId === null || minor.chatId !== chatId)) minor = null;
      if (minor) return minor.stop;

      const key = sameWords(text);
      const entry = byText.get(key);
      if (!entry) return null;
      if (entry.stop.by === 'model') return entry.stop;
      if (entry.stop.situation.where === 'before') {
        // Lines that were corrected have been read again; lines that were taken away have not.
        if (!hasBefore) return entry.stop;
      } else if (chatId === null && entry.chatId !== null) return entry.stop;
      // Another stored chat is another person, with what they wrote to go by: RUMU offers a chat
      // by itself, and the reader has to be able to say that it was the wrong one.
      byText.delete(key);
      return null;
    },

    emptied() {
      if (minor) minor.emptied = true;
    },

    forget(chatId) {
      if (chatId === undefined) {
        byText.clear();
        minor = null;
        return;
      }
      for (const [key, entry] of byText) if (entry.chatId === chatId) byText.delete(key);
      if (minor?.chatId === chatId) minor = null;
    },
  };
}
