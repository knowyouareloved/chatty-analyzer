// Lets plain Node load the repository's TypeScript (core/ and eval/) as it is: imports without an
// extension get ".ts", and @rumu/core is its source. For the scripts in store/ and design/ only.
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

const CORE = new URL('../../core/src/index.ts', import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === '@rumu/core') return next(CORE, context);
    if (/^\.\.?\//.test(specifier) && !/\.\w+$/.test(specifier) && context.parentURL?.startsWith('file:')) {
      const url = new URL(`${specifier}.ts`, context.parentURL);
      if (existsSync(fileURLToPath(url))) return next(url.href, context);
    }
    return next(specifier, context);
  },
});
