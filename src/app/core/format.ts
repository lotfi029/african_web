import type { Locale } from './i18n-strings';

/**
 * NFR-10 has two halves and it's easy to only fix one: Latin digits (the
 * obvious half) and a pinned timezone (the easy one to miss). Without
 * `timeZone: 'UTC'`, `Intl.DateTimeFormat` parses a date-only string like
 * `2026-03-11` as UTC midnight and then renders it in the *runtime's local
 * zone* — so the SSR server and a visitor's browser in a different African
 * timezone can render the same value as two different days: a hydration
 * mismatch and a wrong date at once.
 *
 * A1 (docs/40-ui-ux-pass-2-prompt.md, revising docs/39 §3 item 2): this
 * used to always format as `en-US` regardless of UI locale, on the theory
 * that "Latin digits" meant "English" — which is what made `/ar` news read
 * "September 21, 2026" in the middle of an Arabic page. NFR-10's two rules
 * — Latin digits, UTC — hold for Arabic too, but via `ar-u-nu-latn` (the
 * `-u-nu-latn` Unicode extension forces Latin numerals onto an otherwise-
 * Arabic `Intl.DateTimeFormat`), not by falling back to English. Plain
 * `ar`, never `ar-SA`: some ICU builds default `ar-SA` to the Umm al-Qura
 * calendar, which would silently change the date itself, not just its
 * digits or month names — `calendar: 'gregory'` is pinned explicitly so
 * that can't happen regardless of locale string or ICU data.
 *
 * One formatter per locale, built once at module scope —
 * `Intl.DateTimeFormat` construction is the expensive part; `.format()`
 * itself is cheap and safe to call repeatedly.
 */
const DATE_FORMATTERS: Record<Locale, Intl.DateTimeFormat> = {
  ar: new Intl.DateTimeFormat('ar-u-nu-latn', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
    calendar: 'gregory',
  }),
  en: new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  }),
};

export function formatDate(iso: string | null | undefined, locale: Locale): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return DATE_FORMATTERS[locale].format(date);
}

export function formatDuration(seconds: number | null | undefined): string {
  if (!seconds) return '';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

// FR-V-04: the governance document register needs to show each file's
// size, which is on the wire (MediaAsset.sizeBytes) and was never
// formatted anywhere. Same NFR-10 rule as formatDate — Latin digits
// unconditionally; a unit abbreviation isn't a translation choice.
const BYTE_UNITS = ['B', 'KB', 'MB', 'GB'];

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes === 0) return '0 B';
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), BYTE_UNITS.length - 1);
  const value = bytes / 1024 ** exponent;
  const precision = exponent === 0 ? 0 : 1;
  return `${value.toFixed(precision)} ${BYTE_UNITS[exponent]}`;
}
