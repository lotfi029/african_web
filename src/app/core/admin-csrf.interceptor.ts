import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { AdminAuthService } from './admin-auth.service';

/**
 * Attaches `X-CSRF-Token` to every non-GET/HEAD/OPTIONS request under
 * `/api/v1/admin` (plan B0/B1).
 *
 * The backend's guard is global, not `/admin/*`-scoped, and exempts only
 * GET/HEAD/OPTIONS — `csrf.guard.ts`'s own comment records that an earlier
 * `/admin`-only narrowing was removed because it left `/auth/logout`,
 * `/auth/password` and `/auth/sessions` unchecked even though they're
 * cookie-authenticated. So this interceptor's own scoping (the whole
 * `/api/v1/admin` prefix, not a narrower allowlist of collection routes)
 * has to mirror that — logout, password change and session revocation all
 * need the header exactly as much as a kernel `PATCH`.
 */
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export const adminCsrfInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith('/api/v1/admin')) return next(req);
  if (SAFE_METHODS.has(req.method)) return next(req);

  const token = inject(AdminAuthService).csrfToken();
  if (!token) return next(req);

  return next(req.clone({ setHeaders: { 'X-CSRF-Token': token } }));
};
