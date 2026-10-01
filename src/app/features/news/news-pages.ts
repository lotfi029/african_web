/** Doc 50 §2.4: the list's page size (the API's default; its max is 24). */
export const NEWS_PAGE_SIZE = 12;

/** `?page=` → a page number; anything that isn't a whole number ≥ 1 is page 1. */
export function parsePage(raw: string | null | undefined): number {
  if (!raw || !/^\d{1,6}$/.test(raw)) return 1;
  const n = Number(raw);
  return n >= 1 ? n : 1;
}

/**
 * The page links to show: every page up to 7, otherwise the first, the
 * last and the current one with its neighbours, `null` marking a gap.
 */
export function pageList(page: number, pages: number): (number | null)[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const keep = new Set([1, pages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pages));
  const sorted = [...keep].sort((a, b) => a - b);
  const out: (number | null)[] = [];
  sorted.forEach((n, i) => {
    if (i && n - sorted[i - 1] > 1) out.push(null);
    out.push(n);
  });
  return out;
}

/** The `path` SeoService takes for a list page: page 1 is the bare list. */
export function newsListPath(page: number): string {
  return page > 1 ? `/news?page=${page}` : '/news';
}
