import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideClientHydration, withEventReplay, withIncrementalHydration } from '@angular/platform-browser';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { provideRouter, withInMemoryScrolling, withPreloading, withRouterConfig } from '@angular/router';
import { routes } from './app.routes';
import { IdlePreloadingStrategy } from './core/idle-preloading.strategy';
import { localeInterceptor } from './core/interceptors/locale.interceptor';
import { errorInterceptor } from './core/interceptors/error.interceptor';
import { ssrDegradedInterceptor } from './core/interceptors/ssr-degraded.interceptor';
import { ssrTimeoutInterceptor } from './core/interceptors/ssr-timeout.interceptor';
import { adminCsrfInterceptor } from './core/admin-csrf.interceptor';
import { adminSessionExpiredInterceptor } from './core/admin-session-expired.interceptor';

// No zone-change-detection provider: Angular 22 is zoneless by default
// (zone.js is no longer a dependency at all). Every component here already
// uses OnPush + signals, so this is not a behavior change for the app.
export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // Doc 50 §5: incremental hydration lets a server-rendered `@defer`
    // block (the footer's contact channels) keep its HTML while its code
    // stays out of the initial bundle.
    provideClientHydration(withEventReplay(), withIncrementalHydration()),
    // `paramsInheritanceStrategy: 'always'` (plan W2-3): the `:lang` route
    // now resolves the /home payload once per shell activation; without
    // this, only that exact route's own ActivatedRoute would see it in
    // `.data` — a *routed* descendant like the home page ('' under
    // `:lang`) would not inherit it at all.
    provideRouter(
      routes,
      withRouterConfig({ paramsInheritanceStrategy: 'always' }),
      withInMemoryScrolling({ anchorScrolling: 'enabled', scrollPositionRestoration: 'enabled' }),
      withPreloading(IdlePreloadingStrategy),
    ),
    provideHttpClient(withFetch(), withInterceptors([localeInterceptor, errorInterceptor, adminCsrfInterceptor, adminSessionExpiredInterceptor, ssrDegradedInterceptor, ssrTimeoutInterceptor])),
  ],
};
