/**
 * Editor-entered links (a work-field card, a library file) are either an
 * absolute http(s) URL or a site path. A site path without a locale
 * ("/library/books") gets the current one; one with a locale ("/ar/…") is
 * left alone, so an editor can point an Arabic-only card at an Arabic page.
 */
export interface SmartLink {
  href: string;
  external: boolean;
}

const LOCALE_PREFIX = /^\/(ar|en)(\/|$|[?#])/;

export function smartLink(raw: string | null | undefined, locale: string): SmartLink | null {
  const value = raw?.trim();
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return { href: value, external: true };
  if (!value.startsWith('/') || value.startsWith('//')) return null;
  // API-served files (/files/:publicId) are not app routes.
  if (value.startsWith('/files/')) return { href: value, external: false };
  return { href: LOCALE_PREFIX.test(value) ? value : `/${locale}${value}`, external: false };
}

/** Whether a click should be left to the browser (new tab, download, modifier keys). */
export function isPlainClick(event: MouseEvent): boolean {
  return event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey;
}
