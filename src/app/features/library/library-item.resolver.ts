import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import type { ResolveFn } from '@angular/router';
import { catchError, map, of, type Observable } from 'rxjs';
import { ApiService } from '../../core/api.service';
import type { LibraryDocument, LibraryFeedRow, LibraryItem } from '../../core/api-types.public';

export type LibraryItemResult = { row: LibraryFeedRow } | { notFound: true } | { error: true };

/**
 * Library redesign: one page per library entry. `item` = a link item
 * (GET /library/items/:slug), `doc` = a book or file
 * (GET /library-documents/items/:slug). Same three outcomes as the partner
 * and news resolvers; `?preview=` is forwarded.
 */
export function resolveLibraryEntry(api: ApiService, kind: 'item' | 'doc', slug: string, preview: string | null): Observable<LibraryItemResult> {
  const params = { preview: preview ?? undefined };
  const path = kind === 'item' ? `/library/items/${encodeURIComponent(slug)}` : `/library-documents/items/${encodeURIComponent(slug)}`;
  const req: Observable<LibraryFeedRow> =
    kind === 'item'
      ? api.get<LibraryItem>(path, params).pipe(map((i) => ({ kind: 'item' as const, ...i })))
      : api.get<LibraryDocument>(path, params).pipe(map((d) => ({ kind: 'document' as const, ...d })));
  return req.pipe(
    map((row): LibraryItemResult => ({ row })),
    catchError((err: HttpErrorResponse) => of<LibraryItemResult>(err.status === 404 ? { notFound: true } : { error: true })),
  );
}

export const libraryItemResolver: ResolveFn<LibraryItemResult> = (route) =>
  resolveLibraryEntry(inject(ApiService), route.data['entry'] === 'doc' ? 'doc' : 'item', route.paramMap.get('slug') ?? '', route.queryParamMap.get('preview'));
