import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { LocaleService } from '../locale.service';

/**
 * Angular HTTP interceptor — appends `?lang=` from the active UI locale to
 * every `/api/v1/*` request. Distinct from the backend's own
 * `LocaleInterceptor` (africa_api/src/common/interceptors/locale.interceptor.ts),
 * which reads that same query param to decide how to collapse bilingual
 * fields (plan correction 2).
 */
export const localeInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith('/api/v1')) return next(req);
  // Never clobber a caller-supplied `lang`. `HttpParams.set()` replaces any
  // existing value under the same key — this used to silently overwrite a
  // request's own content filter with the UI locale (plan correction 2 /
  // library-list's content-language filter has since been renamed to
  // `itemLang` specifically to avoid this collision; this guard is the
  // belt-and-braces backstop for any future caller under the same name).
  if (req.params.has('lang')) return next(req);
  const locale = inject(LocaleService).locale();
  return next(req.clone({ params: req.params.set('lang', locale) }));
};
