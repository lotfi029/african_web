import type { AdminApiService } from '../../../core/admin-api.service';
import type { Observable } from 'rxjs';

export type PreviewCollection = 'posts' | 'library_items' | 'meetings';

export interface PreviewTokenResponse {
  token: string;
  expiresInSeconds: number;
}

/**
 * `GET admin/preview-token` (plan B6) — 15-minute expiry, confirmed live
 * (`expiresInSeconds:900`). Mint fresh per click, never cache/reuse a
 * token across clicks.
 *
 * Known gap, deliberately not fixed here: the public site does not yet
 * read a `?preview=` query param anywhere (confirmed by reading
 * `governance.component.ts`'s meeting-detail fetch, and the news/library
 * dialogs — none forward route query params into their API calls). This
 * function mints a real, valid token against the real endpoint and
 * builds the URL the public API contract documents
 * (`news.controller.ts`/`library-public.controller.ts`/
 * `governance.controller.ts`'s own `@ApiQuery({name:'preview'})`
 * doc-comments), but only `meetings` has a public Angular *route* that
 * exists at all (`/governance/:sub/:id`) for that URL to land on — posts
 * and library items have no per-item route, only a client-side dialog
 * fed from an already-fetched list. Wiring the public side to actually
 * consume the token is out of scope for the admin dashboard (Session
 * A's routes/components) and is flagged separately, not silently
 * skipped.
 */
export function mintPreviewToken(api: AdminApiService, collection: PreviewCollection, id: string): Observable<PreviewTokenResponse> {
  return api.raw<PreviewTokenResponse>('get', '/preview-token', undefined, { collection, id });
}
