import { describe, expect, it } from 'vitest';
import { stableStringify } from './dirty-check';

describe('stableStringify', () => {
  it('is independent of key order', () => {
    expect(stableStringify({ a: 1, b: 2 })).toBe(stableStringify({ b: 2, a: 1 }));
  });

  it('treats "", null and undefined as the same "nothing here" value', () => {
    expect(stableStringify({ a: '' })).toBe(stableStringify({ a: null }));
    expect(stableStringify({ a: undefined })).toBe(stableStringify({ a: null }));
  });

  it('still distinguishes a real change from a no-op one', () => {
    expect(stableStringify({ a: 'x' })).not.toBe(stableStringify({ a: 'y' }));
  });

  it('normalises nested objects and arrays too', () => {
    expect(stableStringify({ a: { y: 2, x: 1 } })).toBe(stableStringify({ a: { x: 1, y: 2 } }));
  });

  it('works on a plain array snapshot (mail-settings.component.ts\'s own field-list shape)', () => {
    expect(stableStringify([true, 'log', '', null])).toBe(stableStringify([true, 'log', null, undefined]));
    expect(stableStringify([true, 'log'])).not.toBe(stableStringify([false, 'log']));
  });
});
