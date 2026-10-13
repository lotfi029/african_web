import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { PLATFORM_ID, inject } from '@angular/core';
import { isPlatformServer } from '@angular/common';
import { throwError, timeout } from 'rxjs';

/** How long one SSR-side API call may take before the page renders without it. */
export const SSR_API_TIMEOUT_MS = 5_000;

/**
 * Perf pass 1.8: a slow or hung API must not hang the whole server render.
 * Server-side only — in the browser a slow call just shows its own loading
 * state, and the visitor can still read and navigate.
 *
 * `each`, not `first`: HttpClient emits its `Sent` event immediately, so
 * `first` would be satisfied at once; `each` bounds the wait for the
 * response that follows it. The timeout surfaces as an HttpErrorResponse
 * with status 0 — the same shape as a network failure — so it sits inside
 * errorInterceptor and every resolver's existing `catchError` turns it
 * into the page's empty / error state, exactly as a failed fetch does.
 */
export const ssrTimeoutInterceptor: HttpInterceptorFn = (req, next) => {
  if (!isPlatformServer(inject(PLATFORM_ID))) return next(req);
  return next(req).pipe(
    timeout({
      each: SSR_API_TIMEOUT_MS,
      with: () => throwError(() => new HttpErrorResponse({ status: 0, statusText: 'SSR API timeout', url: req.urlWithParams })),
    }),
  );
};
