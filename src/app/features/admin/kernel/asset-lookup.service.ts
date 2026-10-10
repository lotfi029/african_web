import { Injectable, inject, signal } from '@angular/core';
import { AdminApiService } from '../../../core/admin-api.service';
import type { AdminMediaAsset, PagedResult } from '../../../core/api-types.admin';

/**
 * A small shared cache over `GET admin/media` (plan B5) — the asset
 * picker, the media library's own grid, and every `kind:'asset'` field's
 * thumbnail preview in `inline-editor.component.ts` all need to resolve
 * an asset id to its `publicId`/`altAr`/kind, and there is no single-item
 * `GET admin/media/:id` (confirmed against openapi.json — list/upload/
 * patch/delete only). Capped at the backend's own `MAX_LIMIT` (100,
 * `media.controller.ts`) — media.controller.ts's own doc comment calls
 * this "the collection that grows without bound", so this cache is a
 * reasonable-for-now, not a permanent, answer; a real search/paginated
 * picker is future work once an association's library actually exceeds
 * 100 files.
 */
@Injectable({ providedIn: 'root' })
export class AssetLookupService {
  private readonly api = inject(AdminApiService);

  private readonly _assets = signal<AdminMediaAsset[]>([]);
  private readonly _loaded = signal(false);

  readonly assets = this._assets.asReadonly();
  readonly loaded = this._loaded.asReadonly();

  ensureLoaded(): void {
    if (this._loaded()) return;
    this.refresh();
  }

  refresh(): void {
    this.api.list<PagedResult<AdminMediaAsset>>('media', { limit: 100 }).subscribe((res) => {
      this._assets.set(res.data);
      this._loaded.set(true);
    });
  }

  /**
   * Puts an asset just returned by the API at the top of the cache at once,
   * so a new upload shows without waiting for (or depending on) the
   * `refresh()` that follows it.
   */
  upsert(asset: AdminMediaAsset): void {
    this._assets.update((list) => [asset, ...list.filter((a) => a.id !== asset.id)]);
  }

  byId(id: string | null | undefined): AdminMediaAsset | undefined {
    if (!id) return undefined;
    return this._assets().find((a) => a.id === id);
  }
}
