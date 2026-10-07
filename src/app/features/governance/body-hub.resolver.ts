import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import type { ResolveFn } from '@angular/router';
import { catchError, map, of, type Observable } from 'rxjs';
import { ApiService } from '../../core/api.service';
import type { BodyHubResponse } from '../../core/api-types.public';

export type BodyHubResult = { hub: BodyHubResponse } | { notFound: true } | { error: true };

/**
 * Doc 52 §1.4: the hub page of a governance body. A 404 (unknown or
 * unpublished body) becomes the not-found page; any other failure a 200
 * error state, same as the member profile resolver. No `?preview=`: the
 * API's hub route has none, so an unpublished hub is always a 404.
 */
export function resolveBodyHub(api: ApiService, bodySlug: string): Observable<BodyHubResult> {
  return api.get<BodyHubResponse>(`/governance/bodies/${encodeURIComponent(bodySlug)}`).pipe(
    map((hub): BodyHubResult => ({ hub })),
    catchError((err: HttpErrorResponse) => of<BodyHubResult>(err.status === 404 ? { notFound: true } : { error: true })),
  );
}

export const bodyHubResolver: ResolveFn<BodyHubResult> = (route) => resolveBodyHub(inject(ApiService), route.data['bodySlug'] as string);
