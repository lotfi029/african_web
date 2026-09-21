import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { AdminAuthService } from '../../core/admin-auth.service';

/**
 * Convenience only, not security (FR-A-06) — the real enforcement is
 * server-side on every admin route and write API. This guard exists so a
 * signed-out visitor sees a login screen instead of a broken/empty admin
 * page, and so a signed-in one isn't shown the login form again.
 *
 * If the in-memory session state hasn't been populated yet this tab (a
 * fresh load, or a reload — the CSRF token and user are never persisted,
 * plan B0), it falls back to one `GET admin/me` call before deciding.
 * That's what lets a reload survive without re-login.
 */
export const adminAuthGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AdminAuthService);
  const router = inject(Router);

  if (auth.isAuthenticated()) return true;
  if (auth.checked()) {
    return router.createUrlTree(['/admin/login'], { queryParams: { redirect: state.url } });
  }

  return auth.refreshMe().pipe(
    map(() => (auth.isAuthenticated() ? true : router.createUrlTree(['/admin/login'], { queryParams: { redirect: state.url } }))),
    catchError(() => of(router.createUrlTree(['/admin/login'], { queryParams: { redirect: state.url } }))),
  );
};

/** Inverse of the above — for /admin/login itself, so an already-signed-in
 * visitor is bounced straight to the dashboard rather than shown the form
 * again. */
export const adminGuestGuard: CanActivateFn = () => {
  const auth = inject(AdminAuthService);
  const router = inject(Router);

  if (auth.isAuthenticated()) return router.createUrlTree(['/admin']);
  if (auth.checked()) return true;

  return auth.refreshMe().pipe(
    map(() => (auth.isAuthenticated() ? router.createUrlTree(['/admin']) : true)),
    catchError(() => of(true)),
  );
};
