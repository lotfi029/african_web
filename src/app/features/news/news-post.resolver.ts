import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import type { ResolveFn } from '@angular/router';
import { catchError, map, of, type Observable } from 'rxjs';
import { ApiService } from '../../core/api.service';
import type { NewsDetail } from '../../core/api-types.public';

export type NewsPostResult = { post: NewsDetail } | { notFound: true } | { error: true };

/**
 * Doc 50 §2.5, the beneficiary-post resolver's rule: a 404 (unknown slug,
 * or unpublished without a valid preview token) becomes a real 404 page;
 * any other failure keeps a 200 with an error message, so an API outage
 * never reads to a crawler as a missing page. Forwards `?preview=`.
 */
export function resolveNewsPost(api: ApiService, slug: string, preview: string | null): Observable<NewsPostResult> {
  return api.get<NewsDetail>(`/news/${encodeURIComponent(slug)}`, { preview: preview ?? undefined }).pipe(
    map((post): NewsPostResult => ({ post })),
    catchError((err: HttpErrorResponse) => of<NewsPostResult>(err.status === 404 ? { notFound: true } : { error: true })),
  );
}

export const newsPostResolver: ResolveFn<NewsPostResult> = (route) =>
  resolveNewsPost(inject(ApiService), route.paramMap.get('slug') ?? '', route.queryParamMap.get('preview'));
