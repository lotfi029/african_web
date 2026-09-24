import { describe, expect, it } from 'vitest';
import { formatDate } from './format';

// A1 (docs/40-ui-ux-pass-2-prompt.md): before this pass, `formatDate` always
// used `en-US` regardless of locale, so `/ar` news read "September 21,
// 2026". These lock in the fix: Arabic month names with Latin digits
// (`ar-u-nu-latn`), the Gregorian calendar pinned explicitly (never
// `ar-SA`'s ICU-dependent Umm al-Qura default), and the `timeZone: 'UTC'`
// pin from NFR-10 that keeps a date-only string from rolling to the
// adjacent day depending on the runtime's local zone.
describe('formatDate', () => {
  it('formats an Arabic date with Arabic month names and Latin digits', () => {
    expect(formatDate('2026-09-21', 'ar')).toBe('21 سبتمبر 2026');
  });

  it('formats an English date', () => {
    expect(formatDate('2026-09-21', 'en')).toBe('September 21, 2026');
  });

  it('never renders Eastern Arabic-Indic digits for ar (NFR-10 holds regardless of UI locale)', () => {
    expect(formatDate('2026-09-21', 'ar')).not.toMatch(/[٠-٩]/);
  });

  it('holds the UTC calendar day at the 2026-01-01 edge for both locales', () => {
    expect(formatDate('2026-01-01', 'ar')).toBe('1 يناير 2026');
    expect(formatDate('2026-01-01', 'en')).toBe('January 1, 2026');
  });

  it('returns an empty string for null, undefined or an unparsable date', () => {
    expect(formatDate(null, 'ar')).toBe('');
    expect(formatDate(undefined, 'en')).toBe('');
    expect(formatDate('not-a-date', 'ar')).toBe('');
  });
});
