// Finds Playwright without making it a dependency of the app: CI installs it on its own, and
// this workspace has it preinstalled at /opt/npm-tools.

import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';

const CANDIDATES = [process.env.PLAYWRIGHT_PATH, '/opt/npm-tools/node_modules/playwright'].filter(Boolean);

/** @returns {Promise<typeof import('playwright') | null>} */
export async function loadPlaywright() {
  for (const candidate of CANDIDATES) {
    if (!existsSync(candidate)) continue;
    const require = createRequire(import.meta.url);
    return require(candidate);
  }
  try {
    return await import('playwright');
  } catch {
    return null;
  }
}
