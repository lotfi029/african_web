import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { PLATFORM_ID, RESPONSE_INIT, inject } from '@angular/core';
import { isPlatformServer } from '@angular/common';
import { catchError, throwError } from 'rxjs';
import { SSR_DEGRADED_HEADER } from '../ssr-degraded';

/**
 * Server-only: flags the render as degraded (see ssr-degraded.ts) when an
 * API call fails in a way that is not about the page itself — no answer at
 * all (status 0, which includes ssrTimeoutInterceptor's timeout) or a 5xx.
 * A 404 is a real answer (the not-found page is correct and may be cached
 * by nobody anyway: only 200s are). The error is passed on unchanged.
 */
export const ssrDegradedInterceptor: HttpInterceptorFn = (req, next) => {
  if (!isPlatformServer(inject(PLATFORM_ID))) return next(req);
  const responseInit = inject(RESPONSE_INIT, { optional: true });
  return next(req).pipe(
    catchError((err: unknown) => {
      if (responseInit && err instanceof HttpErrorResponse && (err.status === 0 || err.status >= 500)) {
        const headers = new Headers(responseInit.headers);
        headers.set(SSR_DEGRADED_HEADER, '1');
        responseInit.headers = headers;
      }
      return throwError(() => err);
    }),
  );
};
