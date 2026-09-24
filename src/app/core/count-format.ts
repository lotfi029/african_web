import type { Locale } from './i18n-strings';

// C4 (docs/39 P2 item 12): "12 عنصرًا" needs real Arabic pluralisation --
// zero/one/two/few (3-10)/many (11-99)/other, not a bare "{n} items"
// template. Intl.PluralRules('ar') already implements the CLDR category
// boundaries correctly; this only supplies the wording per category.
const AR_FORMS: Record<Intl.LDMLPluralRule, string> = {
  zero: 'لا عناصر',
  one: 'عنصر واحد',
  two: 'عنصران',
  few: '{n} عناصر',
  many: '{n} عنصرًا',
  other: '{n} عنصر',
};
const EN_FORMS: Record<Intl.LDMLPluralRule, string> = {
  zero: 'No items',
  one: '{n} item',
  two: '{n} items',
  few: '{n} items',
  many: '{n} items',
  other: '{n} items',
};

const AR_RULES = new Intl.PluralRules('ar');
const EN_RULES = new Intl.PluralRules('en');

export function formatItemCount(n: number, locale: Locale): string {
  const rules = locale === 'ar' ? AR_RULES : EN_RULES;
  const forms = locale === 'ar' ? AR_FORMS : EN_FORMS;
  return forms[rules.select(n)].replace('{n}', String(n));
}
