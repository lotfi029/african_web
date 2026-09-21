import type { Locale } from '../../../core/i18n-strings';

/**
 * The public URL a screen's "فتح الصفحة" / "Open page" action links to
 * (plan P5) — always the locale-prefixed public route, in whatever
 * locale the admin is currently viewing (`LocaleService.locale()`, the
 * same signal the admin's own `EN`/`عربي` toggle flips). `path` is
 * relative, with no leading slash — `''` for the homepage itself,
 * `'#stats'` for an anchored home section, `'library/audios'` for a real
 * list page.
 */
export function publicPageHref(locale: Locale, path: string): string {
  return `/${locale}/${path}`;
}
