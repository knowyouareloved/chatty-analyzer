import type { GuideApp } from '../router';

/** What the file picker offers: the exports RUMU reads, and its own copies. */
export const CHAT_FILES = '.zip,.txt,.json,text/plain,application/zip,application/json';

/** Never translated: these are the names on the icons. */
export const APP_NAMES: Record<GuideApp, string> = { whatsapp: 'WhatsApp', line: 'LINE', telegram: 'Telegram', instagram: 'Instagram' };
