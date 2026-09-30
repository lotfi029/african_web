import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import type { ResolveFn } from '@angular/router';
import { catchError, map, of, type Observable } from 'rxjs';
import { ApiService } from '../../core/api.service';
import type { BeneficiaryPost } from '../../core/api-types.public';

export type BeneficiaryPostResult = { post: BeneficiaryPost } | { notFound: true } | { error: true };

/**
 * docs/42 §5.3. Tells a 404 apart from every other failure — not
 * `homeResolver`'s blanket `catchError(() => of(null))`:
 *
 * - 404 (unknown slug, or unpublished without a valid preview token) →
 *   `notFound`, and the page sets a real 404 status;
 * - anything else (API down, timeout, 500) → `error`, and the page keeps a
 *   200 with an error message, so a short outage is never served to
 *   crawlers as "this page doesn't exist".
 *
 * Forwards `?preview=` — the first public page that honours it (the page
 * itself is already `private, no-store`, and the API skips its cache for
 * a preview).
 */
export function resolveBeneficiaryPost(api: ApiService, slug: string, preview: string | null): Observable<BeneficiaryPostResult> {
  return api.get<BeneficiaryPost>(`/beneficiaries/${encodeURIComponent(slug)}`, { preview: preview ?? undefined }).pipe(
    map((post): BeneficiaryPostResult => ({ post })),
    catchError((err: HttpErrorResponse) => of<BeneficiaryPostResult>(err.status === 404 ? { notFound: true } : { error: true })),
  );
}

export const beneficiaryPostResolver: ResolveFn<BeneficiaryPostResult> = (route) =>
  resolveBeneficiaryPost(inject(ApiService), route.paramMap.get('slug') ?? '', route.queryParamMap.get('preview'));
