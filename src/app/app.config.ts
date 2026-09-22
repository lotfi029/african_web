import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideClientHydration, withEventReplay } from '@angular/platform-browser';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { provideRouter, withInMemoryScrolling, withRouterConfig } from '@angular/router';
import { routes } from './app.routes';
import { localeInterceptor } from './core/interceptors/locale.interceptor';
import { errorInterceptor } from './core/interceptors/error.interceptor';
import { adminCsrfInterceptor } from './core/admin-csrf.interceptor';
import { adminSessionExpiredInterceptor } from './core/admin-session-expired.interceptor';

// No zone-change-detection provider: Angular 22 is zoneless by default
// (zone.js is no longer a dependency at all). Every component here already
// uses OnPush + signals, so this is not a behavior change for the app.
export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideClientHydration(withEventReplay()),
    // `paramsInheritanceStrategy: 'always'` (plan W2-3): the `:lang` route
    // now resolves the /home payload once per shell activation; without
    // this, only that exact route's own ActivatedRoute would see it in
    // `.data` — a *routed* descendant like the home page ('' under
    // `:lang`) would not inherit it at all.
    provideRouter(
      routes,
      withRouterConfig({ paramsInheritanceStrategy: 'always' }),
      withInMemoryScrolling({ anchorScrolling: 'enabled', scrollPositionRestoration: 'enabled' }),
    ),
    provideHttpClient(withFetch(), withInterceptors([localeInterceptor, errorInterceptor, adminCsrfInterceptor, adminSessionExpiredInterceptor])),
  ],
};
