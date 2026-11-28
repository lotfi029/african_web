import { describe, expect, it } from 'vitest';
import { storeHref } from './store-link';

describe('storeHref', () => {
  it('is the store home page in the given locale', () => {
    expect(storeHref('ar')).toBe('https://store.africadawah.org/ar/');
    expect(storeHref('en')).toBe('https://store.africadawah.org/en/');
  });

  it('deep-links a store path without doubling the slash', () => {
    expect(storeHref('ar', 'p/quran')).toBe('https://store.africadawah.org/ar/p/quran');
    expect(storeHref('en', '/p/quran')).toBe('https://store.africadawah.org/en/p/quran');
  });
});
