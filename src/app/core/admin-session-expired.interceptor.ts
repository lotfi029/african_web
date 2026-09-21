import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AdminAuthService } from './admin-auth.service';

/**
 * Plan B1: `adminAuthGuard` only checks auth at route entry — if a tab's
 * in-memory `isAuthenticated()` is already (stale-)true, the guard lets a
 * client-side navigation through without re-verifying the server, since
 * re-checking on every route change would mean a `GET admin/me` round
 * trip before every single navigation. That's the right trade-off for
 * navigation, but it leaves a real gap: a session ended elsewhere (a
 * logout in another tab, an admin revoking it, the 8h idle timeout) isn't
 * discovered until that stale tab makes its own next API call — and
 * without this interceptor, that call's 401 would just render as an
 * inline error on whatever screen triggered it, not a redirect.
 *
 * Scoped to `/api/v1/admin`, and explicitly excludes the auth endpoints
 * that are SUPPOSED to 401 as part of their own normal contract — most
 * importantly `login` itself (a wrong password 401s and must stay on the
 * login form with an inline message, not bounce through a redirect
 * loop), and `me` (the guard already handles that 401 directly via
 * `refreshMe()`'s own error path, before this interceptor would add
 * anything).
 */
const EXEMPT_SUFFIXES = ['/auth/login', '/auth/forgot', '/auth/accept', '/auth/reset', '/me'];

export const adminSessionExpiredInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith('/api/v1/admin')) return next(req);
  if (EXEMPT_SUFFIXES.some((suffix) => req.url.includes(suffix))) return next(req);

  const auth = inject(AdminAuthService);
  const router = inject(Router);

  return next(req).pipe(
    catchError((err: HttpErrorResponse) => {
      if (err.status === 401) {
        auth.clearLocalOn401();
        void router.navigateByUrl(`/admin/login?redirect=${encodeURIComponent(router.url)}`);
      }
      return throwError(() => err);
    }),
  );
};
