import { Injectable, inject, signal } from '@angular/core';
import { AdminApiService } from '../../core/admin-api.service';
import type { AdminOverview } from '../../core/api-types.admin';

/**
 * A small shared cache over `GET admin/overview` (plan P3), mirroring
 * `kernel/asset-lookup.service.ts`'s shape — `data`/`loaded` signals plus
 * `ensureLoaded()`/`refresh()`. Two independent consumers need this same
 * response: `AdminShellComponent`'s side nav (per-collection counts on
 * the side nav's count badges) and `AdminOverviewComponent`'s kcards/map/activity
 * panels. Sharing one fetch here, instead of each firing its own
 * `GET admin/overview`, is the whole point of extracting it.
 */
@Injectable({ providedIn: 'root' })
export class AdminOverviewStore {
  private readonly api = inject(AdminApiService);

  private readonly _data = signal<AdminOverview | null>(null);
  private readonly _loaded = signal(false);

  readonly data = this._data.asReadonly();
  readonly loaded = this._loaded.asReadonly();

  ensureLoaded(): void {
    if (this._loaded()) return;
    this.refresh();
  }

  refresh(): void {
    this.api.raw<AdminOverview>('get', '/overview').subscribe((res) => {
      this._data.set(res);
      this._loaded.set(true);
    });
  }
}
