import { environment } from '../../environments/environment';
import type { Locale } from './i18n-strings';

/**
 * The donation store's address for a locale: every donate button on this
 * site leaves for the store at `environment.storeOrigin`, which serves the
 * same two locales under `/ar/` and `/en/`. With an optional store path
 * (`p/<slug>` for one project), a deep link; without one, the store's
 * home page, which lists every project and category.
 */
export function storeHref(locale: Locale, path = ''): string {
  return `${environment.storeOrigin}/${locale}/${path.replace(/^\/+/, '')}`;
}
