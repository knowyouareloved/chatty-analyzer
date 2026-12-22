// What the Worker takes from the core and bundles at build time: the narrator's prompt and the
// schema of what it must write. Both are passed on unchanged in meaning; the core tests them.
export { buildNarratorPrompt, narrativeJsonSchema } from '@rumu/core';
