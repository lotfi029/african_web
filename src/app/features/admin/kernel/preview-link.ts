import type { AdminApiService } from '../../../core/admin-api.service';
import type { Observable } from 'rxjs';

// The API's own names (african_api preview-token.util.ts PreviewCollection).
export type PreviewCollection = 'posts' | 'library_items' | 'meetings' | 'beneficiary_posts' | 'body_members' | 'partners';

/** Doc 50 §3.3: a member's profile, `sub` being `assembly-members` / `board-members`. */
export function memberPreviewHref(locale: string, sub: string, id: string, token: string): string {
  return `/${locale}/governance/${sub}/${encodeURIComponent(id)}?preview=${encodeURIComponent(token)}`;
}

/** Doc 52 §3.4: a partner's page. */
export function partnerPreviewHref(locale: string, slug: string, token: string): string {
  return `/${locale}/partners/${encodeURIComponent(slug)}?preview=${encodeURIComponent(token)}`;
}

/** Doc 50 §2.5: where a news post's preview token opens — its own page. */
export function newsPreviewHref(locale: string, slug: string, token: string): string {
  return `/${locale}/news/${encodeURIComponent(slug)}?preview=${encodeURIComponent(token)}`;
}

export interface PreviewTokenResponse {
  token: string;
  expiresInSeconds: number;
}

/**
 * `GET admin/preview-token` (plan B6) — 15-minute expiry, confirmed live
 * (`expiresInSeconds:900`). Mint fresh per click, never cache/reuse a
 * token across clicks.
 *
 * Where a token can land: `meetings` (`/governance/:sub/:id`) and, since
 * docs/42 §5.3, `beneficiary_posts` — `/:lang/beneficiaries/:slug` is the
 * first public page whose resolver forwards `?preview=` to the API, so a
 * draft post opens exactly as it will look once published (the editor's
 * session cookie also lets `/files` serve its unpublished images). Since
 * doc 50 §2.5 `posts` too: `/:lang/news/:slug?preview=` (newsPreviewHref).
 * Library items still have no per-item public route, so their token has
 * nowhere to go yet.
 */
export function mintPreviewToken(api: AdminApiService, collection: PreviewCollection, id: string): Observable<PreviewTokenResponse> {
  return api.raw<PreviewTokenResponse>('get', '/preview-token', undefined, { collection, id });
}
