import { describe, expect, it } from 'vitest';
import { T } from './i18n-strings';

/** Every key path under `value` ("a.b.c"); array items count as leaves. */
function keyPaths(value: unknown, prefix = ''): string[] {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return [prefix];
  return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) => keyPaths(child, prefix ? `${prefix}.${key}` : key));
}

// Doc 52 ground rules: every label has an Arabic and an English string.
describe('i18n strings', () => {
  it('Arabic and English carry the same keys', () => {
    const ar = new Set(keyPaths(T.ar));
    const en = new Set(keyPaths(T.en));
    expect([...ar].filter((k) => !en.has(k))).toEqual([]);
    expect([...en].filter((k) => !ar.has(k))).toEqual([]);
  });
});
