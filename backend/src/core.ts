// What the backend takes from the core: the prompts, the schemas of what the model must write
// and the lists a request is checked against. All of it is passed on unchanged in meaning; the
// core tests it.
export { buildNarratorPrompt, EXCERPT_WHYS, narrativeJsonSchema } from '@rumu/core';
