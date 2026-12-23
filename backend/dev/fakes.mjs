// The fake models of the dev server, one for each route, and the ways each can be wrong. A
// mode that belongs to another route changes nothing here: the answer is then a true one.
import { FAULTS, narrateWith, UNCAUGHT } from './faults.mjs';
import { read, READ_MODES } from './reader.mjs';
import { reply, REPLY_FAULTS } from './replier.mjs';
/** @typedef {import('../src/endpoints.ts').JobName} JobName */

/** @type {Readonly<Record<JobName, { modes: readonly string[], answer: (request: any, mode: string) => unknown }>>} */
export const FAKES = {
  narrative: { modes: [...Object.keys(FAULTS), ...Object.keys(UNCAUGHT)], answer: narrateWith },
  replies: {
    modes: Object.keys(REPLY_FAULTS),
    answer(request, mode) {
      const fault = Object.hasOwn(REPLY_FAULTS, mode) ? REPLY_FAULTS[mode] : undefined;
      return fault ? fault(reply(request), request) : reply(request);
    },
  },
  screenshot: { modes: READ_MODES, answer: (_request, mode) => read(mode) },
};
