// Lets plain Node load the core's TypeScript as it is. The core's files import each other
// without an extension, as bundlers want it; Node asks for one. This adds ".ts" to those, and
// to nothing else, and is used by the dev server only: the Worker is bundled.
import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, context, next) {
    const inCore = /\/core\/src\/[^/]+\.ts$/.test(context.parentURL ?? '');
    return next(inCore && /^\.\/[\w-]+$/.test(specifier) ? `${specifier}.ts` : specifier, context);
  },
});
