import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { computeStats, ExportError, openExport, parseChat, type OpenOptions } from '../src/index';
import { readInstagram, readTelegram, repairText } from '../src/json-chat';
import { rand } from './helpers/gen';

// Every fixture here is invented and written from what is known of the formats; none was
// taken from, or compared with, a real export.
const utc: OpenOptions = { wallClock: (ms) => ms };
const bytes = (v: unknown): Uint8Array => strToU8(typeof v === 'string' ? v : JSON.stringify(v));
const code = (f: () => unknown): string => { try { f(); return 'no error'; } catch (e) { return e instanceof ExportError ? e.code : String(e); } };
/** UTF-8 written out byte by byte, as Instagram does. */
const broken = (t: string): string => [...strToU8(t)].map((b) => String.fromCharCode(b)).join('');
const T = Date.UTC(2024, 0, 13, 10, 0, 0);

const ig = (them: string, messages: unknown[], extra: object = {}): object => ({ participants: [{ name: broken(them) }, { name: 'Leo' }], messages, title: broken(them), is_still_participant: true, thread_path: 'inbox/x', ...extra });
const igMaya = ig('Maya', [
  { sender_name: 'Leo', timestamp_ms: T + 600_000, content: broken('mañana ❤️') },
  { sender_name: 'Maya', timestamp_ms: T + 500_000, content: 'Reacted 😂 to your message ' },
  { sender_name: 'Leo', timestamp_ms: T + 420_000, content: 'Leo started a video chat', call_duration: 130 },
  { sender_name: 'Maya', timestamp_ms: T + 300_000, photos: [{ uri: 'x.jpg' }] },
  { sender_name: 'Maya', timestamp_ms: T + 240_000, content: 'Maya sent an attachment.', share: { link: 'https://x.example' } },
  { sender_name: 'Maya', timestamp_ms: T + 180_000, is_unsent: true },
  { sender_name: 'Leo', timestamp_ms: T + 60_000, content: 'hey', reactions: [{ reaction: '❤', actor: 'Maya' }] },
  { sender_name: 'Maya', timestamp_ms: T, content: 'hi' },
]);

describe('Instagram', () => {
  it('reads one chat, oldest first, with the kinds', () => {
    const o = openExport(bytes(igMaya), 'message_1.json', utc);
    expect(o.chats).toEqual([{ id: 'ig:0', name: 'Maya', people: ['Maya', 'Leo'], wrote: 2, messages: 7, more: false, lastIso: '2024-01-13T10:10:00', source: 'instagram' }]);
    expect(o.parsed!.messages.map((m) => [m.sender, m.kind, m.text])).toEqual([
      ['Maya', 'text', 'hi'], ['Leo', 'text', 'hey'], ['Maya', 'deleted', ''], ['Maya', 'media', 'Maya sent an attachment.'], ['Maya', 'media', ''], ['Leo', 'call', 'Call, 2 min'], ['Leo', 'text', 'mañana ❤️'],
    ]);
    expect(o.parsed).toMatchObject({ source: 'instagram', dateOrder: 'ymd', dateOrderDecided: true, linesRead: 8, linesUnparsed: 0 });
    expect(computeStats(o.parsed!.messages, { me: 'Leo' }).call_minutes).toEqual({ B: 2 });
  });
  it('puts broken text together, and leaves whole text alone', () => {
    for (const t of ['mañana', '今日は😂', 'Zoë', 'plain']) {
      expect(repairText(broken(t))).toBe(t);
      expect(repairText(t)).toBe(t);
    }
    expect(repairText('Ã')).toBe('Ã'); // not UTF-8: nothing to repair
  });
  it('reads times in the zone of the device unless told otherwise', () => {
    const c = readInstagram([ig('Maya', [{ sender_name: 'Maya', timestamp_ms: T, content: 'hi' }])]);
    const d = new Date(T);
    expect(c.messages[0]!.iso.slice(11, 16)).toBe(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`);
    expect(readInstagram([ig('Maya', [{ sender_name: 'Maya', timestamp_ms: T, content: 'hi' }])], (ms) => ms + 9 * 3_600_000).messages[0]!.iso).toBe('2024-01-13T19:00:00');
  });

  const zip = (extra: Record<string, Uint8Array> = {}): Uint8Array => zipSync({
    'your_instagram_activity/messages/inbox/maya_1/message_1.json': bytes(igMaya),
    'your_instagram_activity/messages/inbox/maya_1/message_2.json': bytes(ig('Maya', [{ sender_name: 'Leo', timestamp_ms: T - 60_000, content: 'older' }])),
    'your_instagram_activity/messages/inbox/ren_2/message_1.json': bytes(ig('蓮', [{ sender_name: broken('蓮'), timestamp_ms: T + 86_400_000, content: broken('おはよう') }])),
    'your_instagram_activity/messages/message_requests/spam_3/message_1.json': bytes(ig('Spam', [])),
    'your_instagram_activity/likes/liked_posts.json': bytes([]),
    '__MACOSX/your_instagram_activity/messages/inbox/maya_1/._message_1.json': bytes('x'),
    ...extra,
  });
  it('lists the chats of a zip, latest first, and says whose it is', () => {
    const o = openExport(zip(), 'instagram-leo.zip', utc);
    expect(o.parsed).toBeNull();
    expect(o.chats.map((c) => [c.name, c.messages, c.more])).toEqual([['蓮', 1, false], ['Maya', 8, false]]);
    expect(o.owner).toBe('Leo');
    // Leo is named in the chat with 蓮 and never wrote there.
    expect(o.chats.map((c) => [c.people.length, c.wrote])).toEqual([[2, 1], [2, 2]]);
  });
  it('reads the one that was picked, all its files together', () => {
    const id = openExport(zip(), 'x.zip', utc).chats[1]!.id;
    const o = openExport(zip(), 'x.zip', { ...utc, pick: id });
    expect(o.parsed!.messages).toHaveLength(8);
    expect(o.parsed!.messages[0]!.text).toBe('older');
    expect(openExport(zip(), 'x.zip', { ...utc, pick: 'nowhere' })).toMatchObject({ chats: [], parsed: null });
  });
  it('lists from the newest files alone when the whole is too large, and still opens one', () => {
    const long = 'x'.repeat(4000);
    const big = zipSync({
      'messages/inbox/maya_1/message_1.json': bytes(igMaya),
      'messages/inbox/maya_1/message_2.json': bytes(ig('Maya', [{ sender_name: 'Leo', timestamp_ms: T - 60_000, content: long }])),
      'messages/inbox/ren_2/message_1.json': bytes(ig('Ren', [{ sender_name: 'Ren', timestamp_ms: T, content: 'a' }])),
      'messages/inbox/ren_2/message_2.json': bytes(ig('Ren', [{ sender_name: 'Ren', timestamp_ms: T - 1, content: long }])),
    });
    const o = openExport(big, 'x.zip', { ...utc, maxTextBytes: 6000 });
    expect(o.chats.map((c) => c.more)).toEqual([true, true]);
    expect(openExport(big, 'x.zip', { ...utc, maxTextBytes: 6000, pick: o.chats[0]!.id }).parsed!.messages).toHaveLength(8);
    expect(code(() => openExport(big, 'x.zip', { ...utc, maxTextBytes: 3000, pick: o.chats[0]!.id }))).toBe('too-large');
    expect(code(() => openExport(big, 'x.zip', { ...utc, maxTextBytes: 100 }))).toBe('too-large');
  });
  it('one chat in the zip needs no choice', () => {
    const o = openExport(zipSync({ 'messages/inbox/maya_1/message_1.json': bytes(igMaya) }), 'x.zip', utc);
    expect(o.parsed!.messages).toHaveLength(7);
  });
});

const tg = (messages: unknown[], extra: object = {}): Record<string, unknown> => ({ name: 'Maya', type: 'personal_chat', id: 42, messages, ...extra });
const say = (from: string, id: string, time: string, text: unknown, extra: object = {}): object => ({ id: 1, type: 'message', date: `2024-01-13T${time}`, from, from_id: id, text, ...extra });
const tgMaya = tg([
  { id: 0, type: 'service', date: '2024-01-13T09:00:00', actor: 'Maya', actor_id: 'user1', action: 'joined_telegram', text: '' },
  say('Maya', 'user1', '10:00:00', 'hi'),
  say('Leo', 'user2', '10:01:00', ['see ', { type: 'link', text: 'https://x.example' }, ' ok']),
  say('Maya', 'user1', '10:02:00', '', { media_type: 'sticker', sticker_emoji: '😂', file: 'x.webp' }),
  say('Maya', 'user1', '10:03:00', 'look', { photo: '(File not included.)' }),
  { id: 5, type: 'service', date: '2024-01-13T10:05:00', actor: 'Leo', actor_id: 'user2', action: 'phone_call', duration_seconds: 605, discard_reason: 'hangup', text: '' },
  { id: 6, type: 'service', date: '2024-01-13T10:30:00', actor: 'Leo', actor_id: 'user2', action: 'phone_call', discard_reason: 'missed', text: '' },
  say('Maya O.', 'user1', '11:00:00', 'new name'),
]);

describe('Telegram', () => {
  it('reads one chat, with a person kept through a change of name', () => {
    const o = openExport(bytes(tgMaya), 'result.json');
    expect(o.chats).toEqual([{ id: 'tg:42', name: 'Maya', people: ['Maya O.', 'Leo'], wrote: 2, messages: 7, more: false, lastIso: '2024-01-13T11:00:00', source: 'telegram' }]);
    expect(o.parsed!.messages.map((m) => [m.sender, m.kind, m.text])).toEqual([
      ['Maya O.', 'text', 'hi'], ['Leo', 'text', 'see https://x.example ok'], ['Maya O.', 'media', '😂'], ['Maya O.', 'text', 'look'], ['Leo', 'call', 'Call, 10 min'], ['Leo', 'call', 'Missed call'], ['Maya O.', 'text', 'new name'],
    ]);
  });
  it('tells two people with one name apart, and names a deleted account', () => {
    const c = readTelegram(tg([say('Sam', 'user1', '10:00:00', 'a'), say('Sam', 'user2', '10:01:00', 'b'), { ...say('', 'user3', '10:02:00', 'c'), from: null }]));
    expect(c.messages.map((m) => m.sender)).toEqual(['Sam', 'Sam (2)', 'Deleted account']);
  });
  it('lists a full export without the notebook, and opens the one picked', () => {
    const full = { about: 'x', personal_information: {}, chats: { about: 'x', list: [tgMaya, tg([say('Ren', 'user9', '12:00:00', 'yo'), say('Leo', 'user2', '12:01:00', 'yo')], { name: 'Ren', id: 7 }), tg([say('Leo', 'user2', '13:00:00', 'note')], { type: 'saved_messages', name: undefined, id: 1 }), tg([], { name: 'Empty', id: 9 })] }, left_chats: { list: [] } };
    const o = openExport(bytes(full), 'result.json');
    expect(o.parsed).toBeNull();
    expect(o.chats.map((c) => c.id)).toEqual(['tg:7', 'tg:42']);
    expect(o.owner).toBe('Leo');
    expect(openExport(bytes(full), 'result.json', { pick: 'tg:42' }).parsed!.messages).toHaveLength(7);
    expect(openExport(zipSync({ 'ChatExport_2024-01-13/result.json': bytes(tgMaya), 'ChatExport_2024-01-13/photos/a.jpg': bytes('x') }), 'x.zip').parsed!.messages).toHaveLength(7);
  });
});

describe('any other file', () => {
  it('WhatsApp and LINE come through as before', () => {
    const text = '[13/01/2024, 10:00:00] Maya: hi\n[13/01/2024, 10:01:00] Leo: hey\n';
    for (const [b, name] of [[bytes(text), 'chat.txt'], [zipSync({ '_chat.txt': bytes(text) }), 'chat.zip']] as const) {
      const o = openExport(b, name);
      expect(o.parsed).toEqual(parseChat(text));
      expect(o.text).toBe(text);
      expect(o.chats).toEqual([{ id: 'text', name: 'Maya, Leo', people: ['Maya', 'Leo'], wrote: 2, messages: 2, more: false, lastIso: '2024-01-13T10:01:00', source: 'whatsapp-ios' }]);
    }
    expect(openExport(bytes('[01/02/2024, 10:00:00] A: x\n[01/02/2024, 10:00:00] B: y'), 'c.txt', { dateOrder: 'mdy' }).parsed!.messages[0]!.iso).toBe('2024-01-02T10:00:00');
  });
  it('says when the export was made as HTML', () => {
    expect(code(() => openExport(zipSync({ 'messages/inbox/maya_1/message_1.html': bytes('<html>') }), 'x.zip'))).toBe('needs-json');
    expect(code(() => openExport(zipSync({ 'ChatExport/messages.html': bytes('<html>') }), 'x.zip'))).toBe('needs-json');
    expect(code(() => openExport(bytes('<!DOCTYPE html><html><div class="history">'), 'messages.html'))).toBe('needs-json');
  });
  it('keeps the errors of readExport', () => {
    expect(code(() => openExport(new Uint8Array(), 'a.txt'))).toBe('empty');
    expect(code(() => openExport(bytes('PK nope'), 'a.zip'))).toBe('zip-unreadable');
    expect(code(() => openExport(zipSync({ 'a.png': bytes('x') }), 'a.zip'))).toBe('zip-no-text');
    expect(code(() => openExport(zipSync({ 'result.json': bytes(tgMaya) }), 'a.zip', { maxTextBytes: 10 }))).toBe('too-large');
  });
  it('JSON of something else is no chat', () => {
    for (const v of ['{}', '[]', '{"a":1}', '{"messages": 5}', '{"messages": [', 'null', '{"chats":{"list":[1,null]}}']) expect(openExport(bytes(v), 'x.json').chats, v).toEqual([]);
  });
  it('strange values are left out and counted, never thrown', () => {
    const odd: unknown[] = [null, 5, 'x', [], {}, { sender_name: 5, timestamp_ms: 'x' }, { sender_name: 'A', timestamp_ms: -1 }, { sender_name: 'A', timestamp_ms: 1e300, content: 'x' }, { sender_name: 'A', timestamp_ms: T, content: { a: 1 } }, { type: 'message', from: 'A', date: 'yesterday', text: 'x' }, { type: 'message', from: 'A', date: '2024-02-31T10:00:00', text: 'x' }, { type: 'message', from: {}, from_id: {}, date: '2024-01-01T10:00:00', text: [null, 5, { text: 7 }] }, { type: 'service', action: 'phone_call' }];
    const r = rand(3);
    for (let i = 0; i < 200; i++) {
      const list = Array.from({ length: r.below(8) }, () => r.pick(odd));
      for (const v of [{ participants: list, messages: list, title: r.pick(odd) }, { name: r.pick(odd), type: 'x', messages: list }, { chats: { list: [{ name: 'a', messages: list }, ...list] } }]) expect(() => openExport(bytes(v), 'x.json')).not.toThrow();
    }
    const c = readTelegram(tg(odd));
    expect(c.messages).toEqual([]);
    expect(c.unread).toBeGreaterThan(5);
  });
});

describe('Instagram: the app\'s own lines, and people\'s', () => {
  const read = (content: string) => {
    const file = { participants: [{ name: 'Ana' }, { name: 'Leo' }], messages: [{ sender_name: 'Ana', timestamp_ms: 1_740_000_000_000, content }] };
    const m = openExport(new TextEncoder().encode(JSON.stringify(file)), 'message_1.json').parsed?.messages[0];
    return [m?.kind, m?.text];
  };
  it.each(['i missed a call from my mom, all good?', 'sorry i missed your video call', 'she just sent a photo', 'then he started a video chat with everyone', 'missed call?? from who', 'perdona, mi jefa inició una videollamada', 'さっき通話が終了した'])('keeps what somebody wrote: %s', (text) => {
    expect(read(text)).toEqual(['text', text]);
  });
  it.each([['Ana started an audio call', 'call'], ['You missed a video call', 'call'], ['Audio call ended', 'call'], ['Ana missed your call.', 'call'], ['Ana inició una videollamada', 'call'], ['Ana sent an attachment.', 'media'], ['Leo sent a reel.', 'media'], ['Anaさんが写真を送信しました', 'media']])('%s is a %s', (text, kind) => {
    expect(read(text)[0]).toBe(kind);
  });
});
