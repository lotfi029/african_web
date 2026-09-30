import { HttpClient, HttpEvent, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

/**
 * Base for every admin write/read call (plan B0). Relative, like
 * `api.service.ts`'s `API_BASE` — same reasoning: server- and client-side
 * both resolve through `src/server.ts`'s `/api` proxy to the real backend,
 * so a bare relative URL is what keeps SSR and the browser hitting the same
 * origin. Admin is client-only (`RenderMode.Client`), so the SSR-specific
 * half of that reasoning doesn't apply here, but there's still exactly one
 * real backend host to reach and no reason to hardcode it twice.
 */
const ADMIN_BASE = '/api/v1/admin';

/**
 * `reorder`'s body is a **bare array** `[{id, sortOrder}]`, not
 * `{items: [...]}` — confirmed at `crud.factory.ts:496` (`Post('reorder')`)
 * and the 11 real reorder paths. Getting this wrong once here is wrong in
 * every one of the ~18 screens B4 builds on this service.
 */
export interface ReorderItem {
  id: string;
  sortOrder: number;
}

/**
 * Same-origin requests send cookies regardless of `withCredentials` — it
 * only matters cross-origin, and `ha_sid` (`sameSite:'strict'`, no `domain`
 * attribute) cannot work cross-origin at all, with or without this flag.
 * Left unset here deliberately; add it only for a genuine cross-origin dev
 * scenario, and if added, don't let it imply cross-origin support that the
 * cookie itself doesn't have.
 */
@Injectable({ providedIn: 'root' })
export class AdminApiService {
  private readonly http = inject(HttpClient);

  list<T>(collection: string, params: Record<string, string | number | undefined> = {}): Observable<T> {
    let httpParams = new HttpParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) httpParams = httpParams.set(key, value);
    }
    return this.http.get<T>(`${ADMIN_BASE}/${collection}`, { params: httpParams });
  }

  get<T>(collection: string, id: string): Observable<T> {
    return this.http.get<T>(`${ADMIN_BASE}/${collection}/${id}`);
  }

  create<T>(collection: string, body: unknown): Observable<T> {
    return this.http.post<T>(`${ADMIN_BASE}/${collection}`, body);
  }

  update<T>(collection: string, id: string, body: unknown): Observable<T> {
    return this.http.patch<T>(`${ADMIN_BASE}/${collection}/${id}`, body);
  }

  remove(collection: string, id: string): Observable<void> {
    return this.http.delete<void>(`${ADMIN_BASE}/${collection}/${id}`);
  }

  publish<T>(collection: string, id: string, isPublished: boolean): Observable<T> {
    return this.http.patch<T>(`${ADMIN_BASE}/${collection}/${id}/publish`, { isPublished });
  }

  /** Bare-array body — see `ReorderItem`'s doc comment. */
  reorder(collection: string, items: ReorderItem[]): Observable<void> {
    return this.http.post<void>(`${ADMIN_BASE}/${collection}/reorder`, items);
  }

  /**
   * `POST admin/media`, multipart. The field name is literally `file` —
   * confirmed only from `media.controller.ts:54` since the spec documents
   * no request body at all for this operation. `HttpClient` sets the
   * correct `multipart/form-data; boundary=…` Content-Type itself for a
   * `FormData` body; never set it by hand (a hand-set header loses the
   * boundary parameter and the request silently fails to parse server-side).
   */
  upload<T>(file: File): Observable<T> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<T>(`${ADMIN_BASE}/media`, formData);
  }

  /**
   * C3 (docs/39 P2 item 11): same request as `upload` above, but with
   * `reportProgress: true` and `observe: 'events'` so the caller sees
   * `HttpEventType.UploadProgress` events (with `.loaded`/`.total`) as the
   * body streams up, not just the final response. A distinct method
   * rather than an overload/option on `upload` — `asset-picker.component.ts`
   * (the other caller) has no progress UI and no reason to switch its own
   * `subscribe({ next: (asset) => … })` shape to handle a stream of
   * `HttpEvent`s just because this screen wants progress.
   */
  uploadWithProgress<T>(file: File): Observable<HttpEvent<T>> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<T>(`${ADMIN_BASE}/media`, formData, { reportProgress: true, observe: 'events' });
  }

  /**
   * Doc 45 §B1: `PUT admin/media/:id/preview`, multipart `file` (PNG/JPEG,
   * ≤ 5 MB) — a PDF's first-page preview, rendered in the browser.
   */
  uploadPreview<T>(id: string, png: Blob): Observable<T> {
    const formData = new FormData();
    formData.append('file', png, 'preview.png');
    return this.http.put<T>(`${ADMIN_BASE}/media/${id}/preview`, formData);
  }

  /**
   * Escape hatch for the bespoke, non-kernel routes (settings, media,
   * submissions, audit, overview, mail/*, cache, auth/*) that don't fit the
   * collection-shaped methods above. Callers build the full path after
   * `ADMIN_BASE` themselves.
   */
  raw<T>(method: 'get' | 'post' | 'put' | 'patch' | 'delete', path: string, body?: unknown, params?: Record<string, string | number | undefined>): Observable<T> {
    let httpParams = new HttpParams();
    for (const [key, value] of Object.entries(params ?? {})) {
      if (value !== undefined) httpParams = httpParams.set(key, value);
    }
    const url = `${ADMIN_BASE}${path}`;
    switch (method) {
      case 'get':
        return this.http.get<T>(url, { params: httpParams });
      case 'post':
        return this.http.post<T>(url, body ?? {}, { params: httpParams });
      case 'put':
        return this.http.put<T>(url, body ?? {}, { params: httpParams });
      case 'patch':
        return this.http.patch<T>(url, body ?? {}, { params: httpParams });
      case 'delete':
        return this.http.delete<T>(url, { params: httpParams });
    }
  }
}
