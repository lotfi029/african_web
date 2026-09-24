/**
 * C4 (docs/39 P2 item 12): mirrors africa_api's own `normalizeAr`
 * (src/common/text/normalize-ar.ts, africa_api repo) character for
 * character, so the admin's client-side row filter treats "the same word"
 * the same way the backend's own search does — أ/إ/آ (not ٱ, which that
 * function doesn't fold either) collapse to ا, ة→ه, ى→ي, ؤ→و, ئ→ي,
 * tashkeel (U+064B–U+0652) and tatweel (U+0640) are stripped, and
 * whitespace is collapsed. Deliberately the same rules, not a superset —
 * folding something the backend doesn't would make this filter *more*
 * forgiving than real search, which is its own kind of inconsistency.
 */
export function normalizeForSearch(value: string): string {
  return value
    .toLowerCase()
    .replace(/[ً-ْـ]/g, '') // tashkeel + tatweel
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Empty query matches everything (no filter applied yet). */
export function matchesSearch(value: string, query: string): boolean {
  const q = normalizeForSearch(query);
  if (!q) return true;
  return normalizeForSearch(value).includes(q);
}
