import type { Services } from '../services';
import { copyHead, copyTail, type CopyChat } from './format';

export interface CopyFile {
  name: string;
  blob: Blob;
}

/** 'rumu-copy-2026-12-23.json': the day on this device's own calendar. */
export function copyName(now: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `rumu-copy-${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}.json`;
}

/**
 * Everything RUMU keeps on this device, as one file. Chat by chat: only one of them is in
 * memory as objects at any time, and its text is made in the engine, not on the page.
 */
export async function makeCopy({ storage, engine }: Pick<Services, 'storage' | 'engine'>, now = new Date()): Promise<CopyFile> {
  const [settings, chats, replies] = await Promise.all([storage.getSettings(), storage.listChats(), storage.listReplies()]);
  const parts: BlobPart[] = [copyHead(now, settings)];
  let first = true;
  for (const chat of chats) {
    const messages = await storage.getMessages(chat.id);
    if (!messages) continue; // deleted in another tab a moment ago
    const [raw, numbers, report, agreedReport, agreedReplies] = await Promise.all([
      storage.getRawText(chat.id),
      storage.getStats(chat.id),
      storage.getNarrative(chat.id),
      storage.getConsent(chat.id),
      storage.getReplyConsent(chat.id),
    ]);
    const agreements = { ...(agreedReport ? { report: agreedReport } : {}), ...(agreedReplies ? { replies: agreedReplies } : {}) };
    const entry: CopyChat = {
      chat,
      messages,
      ...(raw === undefined ? {} : { raw }),
      ...(numbers ? { numbers } : {}),
      ...(report ? { report } : {}),
      ...(Object.keys(agreements).length > 0 ? { agreements } : {}),
    };
    const { pieces } = await engine.writeCopy(entry, first);
    // A Blob of its own, so the browser may move the bytes out of memory.
    parts.push(new Blob(pieces));
    first = false;
  }
  parts.push(copyTail(replies));
  return { name: copyName(now), blob: new Blob(parts, { type: 'application/json' }) };
}

/** Hand a file to the browser's own download. */
export function download({ name, blob }: CopyFile): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  // The download reads the address after this returns; a minute is ample.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
