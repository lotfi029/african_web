import { ResolveFn } from '@angular/router';
import { inject } from '@angular/core';
import { catchError, of } from 'rxjs';
import { ApiService } from '../../core/api.service';
import type { HomePayload } from '../../core/api-types.public';

// `null` signals a failed fetch (plan W0-2): a raw observable here would
// error the resolver and cancel the navigation outright, leaving the
// visitor on a blank page or stuck on the previous route. `HomeComponent`
// renders an error state instead of the home sections when it sees `null`.
export const homeResolver: ResolveFn<HomePayload | null> = () => {
  return inject(ApiService)
    .get<HomePayload>('/home')
    .pipe(catchError(() => of(null)));
};
