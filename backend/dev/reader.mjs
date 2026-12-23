// A stand-in for the model that reads screenshots. It cannot see: whatever picture arrives, it
// returns the same short conversation between two fictional people, so that a test knows what
// to expect. A mode picks another conversation, or a reading that needs correcting.
/** @typedef {import('../src/contract.ts').ScreenshotReading} ScreenshotReading */

/** @type {Record<string, [sender: 'you' | 'them' | 'unknown', text: string][]>} */
const CHATS = {
  ok: [
    ['you', 'did you get home ok?'],
    ['them', 'yes! still thinking about that ramen place'],
    ['them', 'what are you doing this weekend?'],
  ],
  /** The picture shows no messages. */
  'read-nothing': [],
  /** Nobody can tell which side is whose. */
  'read-unsure': [
    ['unknown', 'are we still on for friday'],
    ['unknown', 'i think so, let me check'],
  ],
  'read-es': [
    ['you', 'llegaste bien?'],
    ['them', 'sí! sigo pensando en ese sitio de ramen'],
    ['them', 'qué haces este finde?'],
  ],
  'read-ja': [
    ['you', '無事に着いた？'],
    ['them', 'うん！あのラーメン屋のことまだ考えてる'],
    ['them', '週末は何してるの？'],
  ],
  /** The last message is a clear no: the way from a picture into the stop coach. */
  'read-no': [
    ['you', 'come on, just one drink'],
    ['them', "no. please stop asking me, i'm not interested"],
  ],
};

/** Every conversation but the usual one, by its mode. */
export const READ_MODES = Object.keys(CHATS).filter((mode) => mode !== 'ok');

/** @param {string} mode @returns {ScreenshotReading} */
export const read = (mode) => ({ v: 1, messages: (CHATS[READ_MODES.includes(mode) ? mode : 'ok'] ?? []).map(([sender, text]) => ({ sender, text })) });
