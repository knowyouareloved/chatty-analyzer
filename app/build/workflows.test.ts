// @vitest-environment node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// The workflows only run on GitHub, so a mistake in them shows up after a push. These checks
// read the YAML as text and hold the few facts that are easy to get wrong and that cannot be
// tried locally. Tests run with the app package as the working directory.
const workflow = (name: string) => readFileSync(resolve(process.cwd(), '../.github/workflows', name), 'utf8');

/** The text of one job: from its "  name:" key to the next job or the end of the file. */
function job(text: string, name: string): string {
  const start = text.indexOf(`\n  ${name}:\n`);
  if (start < 0) throw new Error(`no job "${name}"`);
  const rest = text.slice(start + 1);
  const next = rest.slice(1).search(/\n  [a-z][\w-]*:\n/);
  return next < 0 ? rest : rest.slice(0, next + 1);
}

describe('deploy.yml (GitHub Pages)', () => {
  const deploy = workflow('deploy.yml');

  it('gives the token Pages access wherever a step asks the Pages API for something', () => {
    // Found in review: the build job ran actions/configure-pages with a token that could
    // only read the repository's contents. That action asks the Pages API for the site and
    // fails ("Get Pages site failed") without `pages` permission, so nothing was deployed.
    for (const name of ['build', 'deploy']) {
      const text = job(deploy, name);
      if (/actions\/(configure-pages|deploy-pages)@/.test(text)) {
        expect(text, `job ${name}`).toMatch(/permissions:[\s\S]*?\n\s+pages: (read|write)/);
      }
    }
  });

  it('deploys with the permissions GitHub requires: pages write and an identity token', () => {
    const text = job(deploy, 'deploy');
    expect(text).toMatch(/\n\s+pages: write/);
    expect(text).toMatch(/\n\s+id-token: write/);
    expect(text).toMatch(/environment:\s*\n\s+name: github-pages/);
  });

  it('uploads the built app, which works under any sub-path', () => {
    expect(job(deploy, 'build')).toMatch(/actions\/upload-pages-artifact@v\d+\s*\n\s+with:\s*\n\s+path: app\/dist/);
  });
});

describe('every workflow', () => {
  it.each(['ci.yml', 'app.yml', 'deploy.yml'])('%s runs Node 22, the version in package.json "engines"', (name) => {
    const versions = [...workflow(name).matchAll(/node-version: '?(\d+)/g)].map((m) => m[1]);
    for (const v of versions) expect(v).toBe('22');
  });
});

describe('the narrator backend in the workflows', () => {
  it('is given to the deployed build as a repository variable, never as a secret', () => {
    const build = job(workflow('deploy.yml'), 'build');
    expect(build).toMatch(/run: npm run build -w app\s*\n\s+env:\s*\n\s+VITE_RUMU_API: \$\{\{ vars\.VITE_RUMU_API \}\}/);
    expect(workflow('deploy.yml')).not.toMatch(/secrets\./);
  });

  it('is not configured for the build the checks upload: that one must send nothing', () => {
    expect(job(workflow('app.yml'), 'check')).not.toContain('VITE_RUMU_API');
  });

  it('runs the browser test, which builds its own copy against the dev backend', () => {
    const smoke = job(workflow('app.yml'), 'smoke');
    expect(smoke).toContain('run: node app/tests/smoke.mjs');
    // The dev backend is plain Node from this repository: no deploy, no key.
    expect(smoke).not.toMatch(/ANTHROPIC|wrangler/i);
  });
});
