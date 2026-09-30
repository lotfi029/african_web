import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { LocaleService } from '../locale.service';
import { messageForProblem } from '../error-messages';
import type { ProblemDetails } from '../api-types.public';

export interface ApiError extends HttpErrorResponse {
  code?: string;
  uiMessage?: string;
}

/**
 * Normalises every failed `/api/v1/*` call into an ApiError carrying a
 * localized `uiMessage`, from the backend's problem+json `code` field.
 * Callers still branch on `status` for feature-specific handling (e.g. a 503
 * FEATURE_DISABLED donate attempt, or a 429 rate-limited contact submission —
 * plan corrections 4 and 9), but always have a sane default message to show.
 */
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const localeSvc = inject(LocaleService);
  return next(req).pipe(
    catchError((err: HttpErrorResponse) => {
      const problem = err.error as ProblemDetails | undefined;
      const apiError: ApiError = err;
      apiError.code = problem?.code;
      apiError.uiMessage = messageForProblem(problem?.code, problem?.['field'], localeSvc.locale());
      return throwError(() => apiError);
    }),
  );
};
