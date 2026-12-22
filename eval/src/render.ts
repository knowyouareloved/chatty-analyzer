// Writes generated messages as the text of a chat export, in the three formats RUMU reads.
import type { GenMessage } from './generate';

export type Source = 'whatsapp-ios' | 'whatsapp-android' | 'line';
export interface Names { you: string; them: string }

const pad = (n: number): string => String(n).padStart(2, '0');
const WEEK_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEK_JA = ['日', '月', '火', '水', '木', '金', '土'];

/** WhatsApp on iPhone: "[06/01/2025, 09:15:00] Name: text", day first. */
export function renderWhatsAppIos(messages: readonly GenMessage[], names: Names): string {
  return messages.map((m) => {
    const [y, mo, d, h, mi] = m.at;
    const text = m.kind === 'media' ? '\u200eimage omitted' : m.kind === 'call' ? '\u200eVoice call, \u200e12 min' : m.text;
    return `[${pad(d)}/${pad(mo)}/${y}, ${pad(h)}:${pad(mi)}:00] ${names[m.side]}: ${text}\n`;
  }).join('');
}

/** WhatsApp on Android: "06/01/2025, 09:15 - Name: text", day first. */
export function renderWhatsAppAndroid(messages: readonly GenMessage[], names: Names): string {
  return messages.map((m) => {
    const [y, mo, d, h, mi] = m.at;
    const text = m.kind === 'media' ? '<Media omitted>' : m.kind === 'call' ? 'Voice call, 12 min' : m.text;
    return `${pad(d)}/${pad(mo)}/${y}, ${pad(h)}:${pad(mi)} - ${names[m.side]}: ${text}\n`;
  }).join('');
}

/** LINE, in the app's English or Japanese export layout. */
export function renderLine(messages: readonly GenMessage[], names: Names, layout: 'en' | 'ja'): string {
  const out = layout === 'ja'
    ? [`[LINE] ${names.them}とのトーク履歴`, '保存日時：2026/01/01 00:00', '']
    : [`[LINE] Chat history with ${names.them}`, 'Saved on: 01/01/2026, 12:00 AM', ''];
  let day = '';
  for (const m of messages) {
    const [y, mo, d, h, mi] = m.at;
    const key = `${y}-${mo}-${d}`;
    if (key !== day) {
      if (day !== '') out.push('');
      day = key;
      const wd = new Date(Date.UTC(y, mo - 1, d)).getUTCDay();
      out.push(layout === 'ja' ? `${y}/${pad(mo)}/${pad(d)}(${WEEK_JA[wd]})` : `${WEEK_EN[wd]}, ${pad(mo)}/${pad(d)}/${y}`);
    }
    const time = layout === 'ja' ? `${pad(h)}:${pad(mi)}` : `${h % 12 || 12}:${pad(mi)} ${h < 12 ? 'AM' : 'PM'}`;
    const text = m.kind === 'media' ? (layout === 'ja' ? '[写真]' : '[Photo]') : m.kind === 'call' ? (layout === 'ja' ? '☎ 通話時間 12:00' : '☎ Call time 12:00') : m.text;
    out.push(`${time}\t${names[m.side]}\t${text}`);
  }
  return out.join('\n') + '\n';
}
