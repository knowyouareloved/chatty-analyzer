// What the screenshots need from the real code: the exported chat, and proof that the hand-written
// drafts pass the real checker for the request the app will really build.
import './load-ts.mjs';
import { SCENES } from './drafts.mjs';

const core = await import('../../core/src/index.ts');
const { CASES, exportText } = await import('../../eval/src/chats.ts');

export const LANGS = Object.keys(SCENES);

export function scene(lang) {
  const s = SCENES[lang];
  const chat = CASES.find((c) => c.id === s.chat);
  const file = exportText(chat);
  const { messages } = core.parseChat(file);
  const now = Date.parse(`${messages.at(-1).iso}Z`) + 3_600_000;
  const prepared = core.prepareReply({ messages, me: chat.names.you }, { incoming: s.incoming, note: s.note, vibe: 'usual', lang, now });
  if (!prepared.request) throw new Error(`${lang}: the stop coach stopped the message for the screenshots: ${prepared.situation.reason}`);
  const answer = { v: 1, lang, stop: 'none', options: s.options };
  const checked = core.checkReplies(answer, prepared.request);
  if (checked.options.length !== s.options.length) throw new Error(`${lang}: a hand-written draft was refused: ${JSON.stringify(checked.rejected)}`);
  const refused = core.prepareReply(null, { incoming: s.refusal, vibe: 'usual', lang });
  if (refused.situation.reason !== 'said-no') throw new Error(`${lang}: the refusal does not stop`);
  return { ...s, lang, file, names: chat.names, now, answer, request: prepared.request };
}

/** The same check for what the app really sent, whose parts may differ from the ones above. */
export const passes = (answer, request) => core.checkReplies(answer, request).options.length === answer.options.length;
