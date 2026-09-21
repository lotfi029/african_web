import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { LocaleService, isSupportedLocale } from './locale.service';

/**
 * Normalises a missing or unrecognized `:lang` segment to `ar`, and applies
 * the resolved locale to `LocaleService` before returning.
 *
 * The apply half has to live here, not only in ShellComponent's constructor.
 * The router runs guards -> resolvers -> component construction, so
 * `homeResolver`'s HTTP call fires — through `localeInterceptor`, which
 * reads `LocaleService.locale()` — before any component exists. With the
 * only `set()` call site in the shell's constructor, every request resolved
 * against the service's `'ar'` default, so an `/en` page always rendered
 * Arabic content. Rule of thumb: anything a resolver depends on must be set
 * in a guard (or an APP_INITIALIZER), never a component constructor.
 *
 * ShellComponent still owns `<html lang>`/`<html dir>` for the settled
 * route (`shell.component.ts`) — that duplicate `set()` is idempotent and
 * stays the authority if a navigation started here is later cancelled.
 */
export const langGuard: CanActivateFn = (route, state) => {
  const lang = route.paramMap.get('lang');
  if (!isSupportedLocale(lang)) {
    // Preserve the rest of the path rather than discarding it — an unknown
    // `:lang` (e.g. `/fr/library/audios`) should still land on
    // `/ar/library/audios`, not just `/ar`. `route.url` only carries the
    // segment matched by this route (':lang' itself), so the remainder has
    // to come from the full navigation URL on `state`.
    const rest = state.url.replace(/^\/[^/?]*/, '');
    return inject(Router).parseUrl(`/ar${rest}`);
  }
  inject(LocaleService).set(lang);
  return true;
};
