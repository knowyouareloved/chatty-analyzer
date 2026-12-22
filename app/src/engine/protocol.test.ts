import { describe, expect, it } from 'vitest';
import { ANALYZE_STAGES, EngineFailure, IMPORT_STAGES, isEngineEvent, isEngineRequest } from './protocol';

describe('engine protocol', () => {
  it('recognises its own events and nothing else', () => {
    expect(isEngineEvent({ type: 'ready' })).toBe(true);
    expect(isEngineEvent({ type: 'progress', id: 1, stage: 'parsing', step: 2, steps: 3 })).toBe(true);
    expect(isEngineEvent({ type: 'webpackOk' })).toBe(false);
    expect(isEngineEvent(null)).toBe(false);
    expect(isEngineEvent('ready')).toBe(false);
  });

  it('recognises requests by type and numeric id', () => {
    expect(isEngineRequest({ type: 'import', id: 1, input: { kind: 'text', name: 'x', text: '' } })).toBe(true);
    expect(isEngineRequest({ type: 'prepare', id: 2 })).toBe(true);
    expect(isEngineEvent({ type: 'prepared', id: 2, result: {} })).toBe(true);
    expect(isEngineRequest({ type: 'import' })).toBe(false);
    expect(isEngineRequest({ type: 'delete', id: 1 })).toBe(false);
  });

  it('keeps import and analyze stages distinct and ordered', () => {
    expect(IMPORT_STAGES).toEqual(['reading', 'parsing', 'counting']);
    expect(ANALYZE_STAGES).toEqual(['counting']);
  });

  it('carries the error code on EngineFailure', () => {
    const e = new EngineFailure({ code: 'one-person', detail: 'only Maya wrote' });
    expect(e).toBeInstanceOf(Error);
    expect(e.code).toBe('one-person');
    expect(e.message).toBe('only Maya wrote');
    expect(new EngineFailure({ code: 'group', detail: '5', people: 5 }).people).toBe(5);
  });
});
