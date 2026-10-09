import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';

/** `GET /health` (africa_api, AFRICA-FIX H5): which code is running and which migration its database is at. */
export interface ApiVersion {
  commit: string;
  lastMigration: string | null;
}

/**
 * AFRICA-FIX H5: the API's commit and last migration, for the admin footer,
 * so a web running ahead of its API (7-9 Oct 2026) is visible at a glance.
 * `/health` is proxied same-origin by src/server.ts and proxy.conf.mjs (the
 * CSP is `connect-src 'self'`). Loaded once per session; a failure leaves it
 * empty and the footer simply shows nothing.
 */
@Injectable({ providedIn: 'root' })
export class ApiVersionService {
  private readonly http = inject(HttpClient);
  private requested = false;
  readonly version = signal<ApiVersion | null>(null);

  load(): void {
    if (this.requested) return;
    this.requested = true;
    this.http.get<Partial<ApiVersion>>('/health').subscribe({
      next: (v) => {
        if (typeof v?.commit === 'string') this.version.set({ commit: v.commit, lastMigration: typeof v.lastMigration === 'string' ? v.lastMigration : null });
      },
      error: () => this.version.set(null),
    });
  }
}
