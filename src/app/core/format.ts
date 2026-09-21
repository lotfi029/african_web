/**
 * NFR-10 has two halves and it's easy to only fix one: Latin digits (the
 * obvious half) and a pinned timezone (the easy one to miss). Without
 * `timeZone: 'UTC'`, `Intl.DateTimeFormat` parses a date-only string like
 * `2026-03-11` as UTC midnight and then renders it in the *runtime's local
 * zone* — so the SSR server and a visitor's browser in a different African
 * timezone can render the same value as two different days: a hydration
 * mismatch and a wrong date at once. Always `en-US` + UTC, regardless of UI
 * locale — this is a data-formatting choice, not a translation.
 */
const DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'long',
  day: 'numeric',
  timeZone: 'UTC',
});

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return DATE_FORMATTER.format(date);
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
