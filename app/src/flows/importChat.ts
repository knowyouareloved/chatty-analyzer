import type { Progress } from '../engine/client';
import { messageCount } from '../engine/compact';
import { EngineFailure, MAX_INPUT_BYTES, type ChatChoice, type ImportInput, type ImportResult } from '../engine/protocol';
import type { Key, Params } from '../i18n';
import type { Services } from '../services';
import { answerWho } from './answerWho';
import { newId, type ChatRecord } from '../storage';

// Importing a chat, start to finish: read it with the engine, then store it on the device.
// Screens call these; nothing here touches the DOM.

/** An import problem as words: which title and body from PRODUCT.md, and their holes. */
export interface ImportProblem {
  title: Key;
  body?: Key;
  params?: Params;
}

/** Thrown when the chat was read fine but could not be written to on-device storage. */
export class SaveFailure extends Error {
  constructor(cause: unknown) {
    super('The chat could not be saved on the device.', { cause });
    this.name = 'SaveFailure';
  }
}

/** The file holds several chats (Instagram, Telegram): the user has to say which. */
export class ChooseChat extends Error {
  constructor(readonly choice: ChatChoice) {
    super(`${choice.chats.length} chats to choose from`);
    this.name = 'ChooseChat';
  }
}

export function describeProblem(error: unknown): ImportProblem {
  if (error instanceof SaveFailure) return { title: 'err.save.title', body: 'err.save.body' };
  if (error instanceof EngineFailure) {
    switch (error.code) {
      case 'no-messages':
      case 'no-chats':
        return { title: 'err.notchat.title', body: 'err.notchat.body' };
      case 'zip-without-chat':
        return { title: 'err.zip.title', body: 'err.zip.body' };
      case 'needs-json':
        return { title: 'err.html.title', body: 'err.html.body' };
      case 'empty':
        return { title: 'err.empty.title' };
      case 'group':
        return { title: 'err.group.title', body: 'err.group.body', params: { n: error.people ?? 3 } };
      case 'one-person':
        return { title: 'err.group.title', body: 'err.solo.body' };
      case 'too-large':
        return { title: 'err.big.title', body: 'err.big.body' };
      case 'bad-copy':
        return { title: 'data.back.bad.title', body: 'data.back.bad.body' };
      case 'unreadable-file':
      case 'unknown':
        return { title: 'err.read.title', body: 'err.read.body' };
    }
  }
  return { title: 'err.read.title', body: 'err.read.body' };
}

/** Read a picked or dropped file into memory, refusing one that is clearly not a chat export. */
export async function inputFromFile(file: File): Promise<ImportInput> {
  if (file.size > MAX_INPUT_BYTES) {
    throw new EngineFailure({ code: 'too-large', detail: `${file.size} bytes` });
  }
  let buffer: ArrayBuffer;
  try {
    buffer = await file.arrayBuffer();
  } catch (error) {
    throw new EngineFailure({ code: 'unreadable-file', detail: String(error) });
  }
  return { kind: 'file', name: file.name, bytes: new Uint8Array(buffer) };
}

export function chatRecordFrom(
  result: ImportResult,
  options: { id: string; fileName: string; sample: boolean; importedAt: number },
): ChatRecord {
  return {
    id: options.id,
    fileName: options.fileName,
    sample: options.sample,
    source: result.source,
    dateOrder: result.dateOrder,
    dateOrderDecided: result.dateOrderDecided,
    linesRead: result.linesRead,
    linesUnparsed: result.linesUnparsed,
    participants: result.participants,
    me: null,
    meAnswered: false,
    messageCount: messageCount(result.messages),
    firstIso: result.stats.range[0] ?? null,
    lastIso: result.stats.range[1] ?? null,
    importedAt: options.importedAt,
  };
}

export interface ImportOptions {
  sample?: boolean;
  onProgress?: (progress: Progress) => void;
  /** The chat to read, when the file holds several. */
  pick?: string;
  /** Lets the caller abandon the import: checked before anything is stored. */
  cancelled?: () => boolean;
}

/**
 * Read a chat and store it with its first stats. Resolves with the stored chat, or with null
 * if the caller cancelled (in which case nothing was stored). Throws ChooseChat when the file
 * holds several chats and none was picked.
 */
export async function importAndStore(
  services: Services,
  input: ImportInput,
  options: ImportOptions = {},
): Promise<ChatRecord | null> {
  const opened = await services.engine.importChat(input, { onProgress: options.onProgress, pick: options.pick });
  if (options.cancelled?.()) return null;
  if ('choose' in opened) throw new ChooseChat(opened.choose);
  const result = opened.chat;
  const chat = chatRecordFrom(result, {
    id: newId(),
    fileName: input.name,
    sample: options.sample ?? false,
    importedAt: Date.now(),
  });
  try {
    await services.storage.saveChat(chat, result.messages, result.text);
    await services.storage.saveStats({
      chatId: chat.id,
      me: null,
      stats: result.stats,
      flags: result.flags,
      computedAt: Date.now(),
    });
  } catch (error) {
    // Do not leave half a chat behind.
    await services.storage.deleteChat(chat.id).catch(() => undefined);
    throw new SaveFailure(error);
  }
  // Best effort: ask the browser not to evict what the user just imported.
  void services.storage.requestPersistence();
  return chat;
}

/** The bundled sample is fictional (reference/examples/sample_chat.txt), and so is its "you". */
export const SAMPLE_NAME = 'sample_chat.txt';
export const SAMPLE_YOU = 'Leo Brandt';

/**
 * The sample chat, ready to read: RUMU knows who "you" is in its own sample, so nothing is
 * asked. When it is already stored it is opened as it is, not stored a second time.
 */
export async function storeSample(services: Services, chats: readonly ChatRecord[], options: ImportOptions = {}): Promise<ChatRecord | null> {
  const there = chats.find((chat) => chat.sample && chat.meAnswered);
  if (there) return there;
  let text: string;
  try {
    text = await services.loadSample();
  } catch (error) {
    throw new EngineFailure({ code: 'unreadable-file', detail: String(error) });
  }
  const chat = await importAndStore(services, { kind: 'text', name: SAMPLE_NAME, text }, { ...options, sample: true });
  if (!chat || options.cancelled?.()) return null;
  const you = chat.participants.find((p) => p.name === SAMPLE_YOU) ?? chat.participants[1]!;
  return answerWho(services, chat, you.name);
}
