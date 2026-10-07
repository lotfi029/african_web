import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import type { ResolveFn } from '@angular/router';
import { catchError, map, of, type Observable } from 'rxjs';
import { ApiService } from '../../core/api.service';
import type { PartnerDetail } from '../../core/api-types.public';

export type PartnerResult = { partner: PartnerDetail } | { notFound: true } | { error: true };

/**
 * Doc 52 §3.2: same three outcomes as the news resolver — a 404 (unknown,
 * malformed or unpublished slug) renders the not-found page, any other
 * failure a 200 error state. `?preview=` is forwarded (collection=partners).
 */
export function resolvePartner(api: ApiService, slug: string, preview: string | null): Observable<PartnerResult> {
  return api.get<PartnerDetail>(`/partners/${encodeURIComponent(slug)}`, { preview: preview ?? undefined }).pipe(
    map((partner): PartnerResult => ({ partner })),
    catchError((err: HttpErrorResponse) => of<PartnerResult>(err.status === 404 ? { notFound: true } : { error: true })),
  );
}

export const partnerResolver: ResolveFn<PartnerResult> = (route) =>
  resolvePartner(inject(ApiService), route.paramMap.get('slug') ?? '', route.queryParamMap.get('preview'));
