import { HttpClient, HttpParams } from '@angular/common/http';
import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { Observable, defer, shareReplay, tap } from 'rxjs';
import type { MediaVariantLabel } from './api-types.public';

/**
 * Always relative — the same URL is used server- and client-side so
 * Angular's HTTP transfer-state cache actually matches and the browser
 * doesn't redundantly re-fetch on hydration. `server.ts` proxies `/api`
 * (and `/files`) straight through to the backend itself, both for a real
 * browser hitting this Node process directly and for the SSR process's own
 * self-referential HttpClient calls — see the proxy middleware there for
 * why a bare relative URL can't just be left to "resolve on its own", and
 * app.config.server.ts's HTTP_TRANSFER_CACHE_ORIGIN_MAP for why the SSR
 * self-call resolving against a *different* origin (plan B4) doesn't
 * break that cache-key match.
 */
const API_BASE = '/api/v1';

/** Browser-only memo for public GETs: going back and forth between pages
 *  (governance rail, library tabs) reuses the answer instead of waiting on
 *  the API again. Short-lived — the API's own cache is the source of truth. */
const MEMO_TTL_MS = 60_000;
const MEMO_MAX = 60;

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly memo = new Map<string, { at: number; obs: Observable<unknown> }>();

  get<T>(path: string, params: Record<string, string | number | undefined> = {}): Observable<T> {
    let httpParams = new HttpParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) httpParams = httpParams.set(key, value);
    }
    // No `withCredentials` (plan B4 finding): every public endpoint these
    // two methods call is anonymous and reads no cookie — confirmed by
    // grepping africa_api's controllers for the public routes this
    // service hits. `withCredentials: true` was set unconditionally here
    // from this file's very first commit with no comment explaining why,
    // and it has a real cost: Angular's HTTP transfer cache excludes any
    // credentialed request by default (hasOutgoingCredentials in
    // @angular/common/http), so every single call through this service
    // was silently uncacheable — every SSR-rendered API response was
    // re-fetched again on hydration, for no benefit.
    const url = `${API_BASE}${path}`;
    if (!this.isBrowser) return this.http.get<T>(url, { params: httpParams });

    // Same key the transfer cache would use; the locale interceptor adds
    // `?lang=` later, but a locale switch is a full reload (header.component
    // switchLocale), so one page load never sees two locales.
    const key = `${url}?${httpParams.toString()}`;
    const hit = this.memo.get(key);
    if (hit && Date.now() - hit.at < MEMO_TTL_MS) return hit.obs as Observable<T>;

    const obs = defer(() => this.http.get<T>(url, { params: httpParams })).pipe(
      tap({ error: () => this.memo.delete(key) }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    this.memo.set(key, { at: Date.now(), obs });
    if (this.memo.size > MEMO_MAX) this.memo.delete(this.memo.keys().next().value!);
    return obs;
  }

  post<T>(path: string, body: unknown): Observable<T> {
    return this.http.post<T>(`${API_BASE}${path}`, body);
  }

  /**
   * `/files/*` sits outside the `/api/v1` prefix on the backend (main.ts
   * excludes it from setGlobalPrefix) — never build this URL through
   * `get()`'s API_BASE (plan correction 5).
   */
  fileUrl(publicId: string, variant: MediaVariantLabel): string {
    return `/files/${publicId}/${variant}`;
  }
}
