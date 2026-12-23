// What the backend takes from the core: the prompts, the schemas of what the model must write
// and the lists a request is checked against. All of it is passed on unchanged in meaning; the
// core tests it.
export {
  buildNarratorPrompt, buildReadingPrompt, buildReplyPrompt, checkReading, EXCERPT_WHYS,
  narrativeJsonSchema, readingJsonSchema, replyJsonSchema, validateReplyRequest,
} from '@rumu/core';
