import { inject } from '@angular/core';
import { CanActivateChildFn, CanActivateFn, Router, UrlTree } from '@angular/router';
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

  if (auth.isAuthenticated()) return passwordChangeRedirect(auth, router, state.url) ?? true;
  if (auth.checked()) {
    return router.createUrlTree(['/admin/login'], { queryParams: { redirect: state.url } });
  }

  return auth.refreshMe().pipe(
    map(() => (auth.isAuthenticated() ? (passwordChangeRedirect(auth, router, state.url) ?? true) : router.createUrlTree(['/admin/login'], { queryParams: { redirect: state.url } }))),
    catchError(() => of(router.createUrlTree(['/admin/login'], { queryParams: { redirect: state.url } }))),
  );
};

/** Doc 50 §6.4: the form every admin route leads to while a password change is owed. */
export const CHANGE_PASSWORD_PATH = '/admin/account/password';

/**
 * While `mustChangePassword` is set, every admin page but the change form
 * leads there, carrying where the user was going. Null = let it through.
 */
export function passwordChangeRedirect(auth: AdminAuthService, router: Router, url: string): UrlTree | null {
  if (!auth.mustChangePassword() || url.split(/[?#]/)[0] === CHANGE_PASSWORD_PATH) return null;
  return router.createUrlTree([CHANGE_PASSWORD_PATH], { queryParams: { redirect: url } });
}

/** Doc 50 §6.4, on the admin shell's children: moving between admin pages re-checks, not only entering the shell. */
export const adminPasswordChangeGuard: CanActivateChildFn = (_route, state) => passwordChangeRedirect(inject(AdminAuthService), inject(Router), state.url) ?? true;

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
