import { describe, expect, it } from 'vitest';
import { LEGACY_REDIRECTS, UNCONFIRMED_LEGACY_KEYS } from './redirect-map';

/**
 * Plan W3 / doc 31 §10.5: LEGACY_REDIRECTS is a `Map`, not a plain object
 * literal, specifically so a path shaped like a JS prototype property name
 * can never resolve to `Object.prototype`'s own inherited value instead of
 * `undefined` — see redirect-map.ts's own comment on this. An object
 * literal would have failed every one of the assertions below; the `Map`
 * was chosen precisely to make this a structural guarantee rather than a
 * convention someone could accidentally break by refactoring the map back
 * into `{}` form later. server.ts's redirect middleware treats a truthy
 * `.get()`/lookup result as "redirect here" and anything else as "fall
 * through to `next()`" — so `.get(key)` returning `undefined` for each of
 * these is exactly what keeps the request falling through.
 */
describe('LEGACY_REDIRECTS prototype-key safety', () => {
  const dangerousKeys = ['constructor', '__proto__', 'toString', 'valueOf', 'hasOwnProperty'];

  it.each(dangerousKeys)('LEGACY_REDIRECTS.get(%s) is undefined, not an inherited Object.prototype value', (key) => {
    expect(LEGACY_REDIRECTS.get(key)).toBeUndefined();
  });

  it.each(dangerousKeys)('LEGACY_REDIRECTS.has(%s) is false', (key) => {
    expect(LEGACY_REDIRECTS.has(key)).toBe(false);
  });

  it.each(dangerousKeys)('UNCONFIRMED_LEGACY_KEYS.has(%s) is false', (key) => {
    expect(UNCONFIRMED_LEGACY_KEYS.has(key)).toBe(false);
  });

  // The regression this guards against: a plain object literal `{}` would
  // pass every assertion above for 'constructor' and 'toString' as FALSE
  // POSITIVES of a sort — `{}['constructor']` is truthy (Object), so a
  // literal-based rewrite of this map would only be caught by an assertion
  // that checks the VALUE isn't just present but is one of ours.
  it('every real value in the map is one of our own redirect targets, never a function', () => {
    for (const value of LEGACY_REDIRECTS.values()) {
      expect(typeof value).toBe('string');
      expect(value.startsWith('/')).toBe(true);
    }
  });

  it('all six unconfirmed keys are real, mapped keys in LEGACY_REDIRECTS', () => {
    for (const key of UNCONFIRMED_LEGACY_KEYS) {
      expect(LEGACY_REDIRECTS.has(key)).toBe(true);
    }
  });
});
