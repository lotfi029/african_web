import { describe, expect, it } from 'vitest';
import { matchesSearch, normalizeForSearch } from './text-search';

// C4 (docs/39 P2 item 12): matches africa_api's own normalizeAr exactly
// (character for character, confirmed against
// africa_api/src/common/text/normalize-ar.ts) -- not a superset of it.
describe('normalizeForSearch', () => {
  it('folds أ/إ/آ to ا, but not ٱ (the API does not fold that one either)', () => {
    expect(normalizeForSearch('أحمد')).toBe(normalizeForSearch('احمد'));
    expect(normalizeForSearch('إحمد')).toBe(normalizeForSearch('احمد'));
    expect(normalizeForSearch('آحمد')).toBe(normalizeForSearch('احمد'));
    expect(normalizeForSearch('ٱحمد')).not.toBe(normalizeForSearch('احمد'));
  });

  it('folds ة to ه', () => {
    expect(normalizeForSearch('مكتبة')).toBe(normalizeForSearch('مكتبه'));
  });

  it('folds ى to ي', () => {
    expect(normalizeForSearch('فتوى')).toBe(normalizeForSearch('فتوي'));
  });

  it('folds ؤ to و', () => {
    expect(normalizeForSearch('مؤتمر')).toBe(normalizeForSearch('موتمر'));
  });

  it('folds ئ to ي', () => {
    expect(normalizeForSearch('مسئول')).toBe(normalizeForSearch('مسيول'));
  });

  it('strips tashkeel and tatweel', () => {
    expect(normalizeForSearch('مُحَمَّـد')).toBe(normalizeForSearch('محمد'));
  });

  it('collapses whitespace and lowercases Latin text', () => {
    expect(normalizeForSearch('  Hello   World  ')).toBe('hello world');
  });
});

describe('matchesSearch', () => {
  it('matches regardless of alef/hamza or diacritic differences', () => {
    expect(matchesSearch('أحمد الشيخ', 'احمد')).toBe(true);
    expect(matchesSearch('مُحَمَّد', 'محمد')).toBe(true);
  });

  it('an empty query matches everything', () => {
    expect(matchesSearch('anything', '')).toBe(true);
    expect(matchesSearch('anything', '   ')).toBe(true);
  });

  it('a non-matching query does not match', () => {
    expect(matchesSearch('أحمد', 'محمد')).toBe(false);
  });
});
