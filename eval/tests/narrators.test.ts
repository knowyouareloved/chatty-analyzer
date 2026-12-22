import { describe, expect, it } from 'vitest';
import { FAKE_MODES } from '../src/fake';
import { narratorsFromEnv, resultFile } from '../src/narrators';

describe('narratorsFromEnv', () => {
  it('measures every fake mode when no backend is named', () => {
    expect(narratorsFromEnv({}).map((n) => n.name)).toEqual(FAKE_MODES.map((m) => `fake:${m}`));
    expect(narratorsFromEnv({ RUMU_EVAL_API: '  ' }).length).toBe(FAKE_MODES.length);
    expect(narratorsFromEnv({}).every((n) => n.spoiled !== undefined)).toBe(true);
  });
  it('measures the backend at RUMU_EVAL_API', () => {
    const [n, ...rest] = narratorsFromEnv({ RUMU_EVAL_API: 'http://localhost:8787' });
    expect(rest).toEqual([]);
    expect(n?.name).toBe('backend');
    expect(n?.spoiled).toBeUndefined(); // a real narrator does not say what it got wrong
  });
  it('names the run and splits it by dev-server mode', () => {
    expect(narratorsFromEnv({ RUMU_EVAL_API: 'http://localhost:8787', RUMU_EVAL_NAME: 'prompt-v2' }).map((n) => n.name)).toEqual(['prompt-v2']);
    expect(narratorsFromEnv({ RUMU_EVAL_API: 'http://localhost:8787', RUMU_EVAL_MODES: 'ok, wrong-number,,joke-in-safety' }).map((n) => n.name)).toEqual(['backend:ok', 'backend:wrong-number', 'backend:joke-in-safety']);
  });
});

describe('resultFile', () => {
  it('makes a file name that is safe everywhere', () => {
    expect(resultFile('fake:wrong-number')).toBe('fake-wrong-number.json');
    expect(resultFile('prompt v2 / try#3')).toBe('prompt-v2-try-3.json');
    expect(resultFile('../../etc/passwd')).toBe('..-..-etc-passwd.json');
  });
});
