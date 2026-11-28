import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { EMPTY, catchError, throwError } from 'rxjs';
import { AdminAuthService } from './admin-auth.service';
import { AdminReauthService } from './admin-reauth.service';
import { UnsavedWorkService } from './unsaved-work.service';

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
 *
 * Review W2: the redirect destroyed whatever the editor had typed — the
 * 401 is usually discovered by exactly the save that would have kept it.
 * So when a form holds an unsaved draft (`UnsavedWorkService`), nothing
 * navigates: the error goes back to the screen (its save fails, the form
 * stays open and dirty) and the re-sign-in dialog opens over it. Local
 * auth state is left alone in that case — clearing it would reshape the
 * shell under the dialog, and signing in again replaces it anyway.
 */
const EXEMPT_PARTS = ['/auth/login', '/auth/forgot', '/auth/accept', '/auth/reset', '/auth/password'];

/** `/me` must be the whole last segment — a plain `includes('/me')` also matched `/admin/members`. */
export function isExemptAdminUrl(url: string): boolean {
  const path = url.split(/[?#]/)[0];
  return path.endsWith('/me') || EXEMPT_PARTS.some((part) => path.includes(part));
}

export const adminSessionExpiredInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith('/api/v1/admin')) return next(req);
  if (isExemptAdminUrl(req.url)) return next(req);

  const auth = inject(AdminAuthService);
  const router = inject(Router);
  const unsaved = inject(UnsavedWorkService);
  const reauth = inject(AdminReauthService);

  return next(req).pipe(
    catchError((err: HttpErrorResponse) => {
      if (err.status === 401) {
        if (unsaved.any()) {
          reauth.open('login');
          return throwError(() => err);
        }
        auth.clearLocalOn401();
        void router.navigateByUrl(`/admin/login?redirect=${encodeURIComponent(router.url)}`);
      }
      // Doc 50 §6.4: a password change is owed — go to the form, and
      // swallow the error so the screen that asked shows no toast.
      if (err.status === 403 && (err.error as { code?: string } | null)?.code === 'PASSWORD_CHANGE_REQUIRED') {
        auth.markPasswordChangeRequired();
        // Review W2: not with a draft open — the save fails visibly
        // instead, and the dialog sends the change to a new tab.
        if (unsaved.any()) {
          reauth.open('password');
          return throwError(() => err);
        }
        if (!router.url.startsWith('/admin/account/password')) {
          void router.navigate(['/admin/account/password'], { queryParams: { redirect: router.url } });
        }
        return EMPTY;
      }
      return throwError(() => err);
    }),
  );
};
