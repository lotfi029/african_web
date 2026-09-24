import { describe, expect, it } from 'vitest';
import { formatItemCount } from './count-format';

// C4 (docs/39 P2 item 12): real Arabic pluralisation for the collection
// count ("12 عنصرًا"), not a bare "{n} items" template.
describe('formatItemCount', () => {
  it('ar: zero/one/two/few/many categories', () => {
    expect(formatItemCount(0, 'ar')).toBe('لا عناصر');
    expect(formatItemCount(1, 'ar')).toBe('عنصر واحد');
    expect(formatItemCount(2, 'ar')).toBe('عنصران');
    expect(formatItemCount(3, 'ar')).toBe('3 عناصر');
    expect(formatItemCount(10, 'ar')).toBe('10 عناصر');
    expect(formatItemCount(11, 'ar')).toBe('11 عنصرًا');
    expect(formatItemCount(99, 'ar')).toBe('99 عنصرًا');
  });

  it('en: singular/plural (Intl.PluralRules("en") only ever selects "one" or "other" -- 0 falls into "other", same as any other plural count)', () => {
    expect(formatItemCount(0, 'en')).toBe('0 items');
    expect(formatItemCount(1, 'en')).toBe('1 item');
    expect(formatItemCount(2, 'en')).toBe('2 items');
    expect(formatItemCount(12, 'en')).toBe('12 items');
  });
});
